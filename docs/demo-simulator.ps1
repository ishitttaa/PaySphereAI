[CmdletBinding()]
param(
    [string]$BaseUrl = 'http://localhost:8080/api/v1',
    [string]$ProductCode = 'PAYSPHERE-BASIC'
)

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')
$apiAddress = [uri]$BaseUrl
if (-not $apiAddress.IsLoopback) {
    throw 'Use a local PaySphere simulator for this demo.'
}

function Invoke-PaySphereDemoRequest {
    param(
        [string]$Path,
        [string]$Method = 'Get',
        [hashtable]$Body,
        [hashtable]$Headers
    )
    $request = @{ Uri = "$BaseUrl$Path"; Method = $Method }
    if ($Body) {
        $request.ContentType = 'application/json'
        $request.Body = ConvertTo-Json $Body -Depth 5 -Compress
    }
    if ($Headers) { $request.Headers = $Headers }
    $response = Invoke-RestMethod @request
    if ($response.success -ne $true) { throw "PaySphere did not complete $Method $Path." }
    return $response.data
}

$health = Invoke-PaySphereDemoRequest -Path '/health'
if ($health.gatewayMode -ne 'SIMULATOR') {
    throw 'PaySphere must report SIMULATOR mode. This demo handles no real money.'
}
if (-not $env:ADMIN_EMAIL -or -not $env:ADMIN_PASSWORD) {
    throw 'Load your local admin credentials with the repository load-env.ps1 script.'
}

$login = Invoke-PaySphereDemoRequest -Path '/auth/login' -Method Post -Body @{
    email = $env:ADMIN_EMAIL
    password = $env:ADMIN_PASSWORD
}
if ($login.roles -notcontains 'PLATFORM_ADMIN' -or -not $login.accessToken) {
    throw 'An authenticated platform administrator is required for this demo.'
}
$staff = @{ Authorization = "Bearer $($login.accessToken)" }

$order = Invoke-PaySphereDemoRequest -Path '/orders' -Method Post -Body @{ productCode = $ProductCode }
if (-not $order.id -or $order.razorpayOrderId -notlike 'order_sim_*') { throw 'Missing simulator order.' }
$attempt = Invoke-PaySphereDemoRequest -Path '/simulator/pay' -Method Post -Body @{
    razorpayOrderId = $order.razorpayOrderId
    outcome = 'SUCCESS'
    international = $true
}
if (-not $attempt.razorpayPaymentId -or -not $attempt.razorpaySignature) {
    throw 'The simulator did not return a verifiable payment.'
}
$payment = Invoke-PaySphereDemoRequest -Path '/payments/verify' -Method Post -Body @{
    razorpayOrderId = $attempt.razorpayOrderId
    razorpayPaymentId = $attempt.razorpayPaymentId
    razorpaySignature = $attempt.razorpaySignature
}
if (-not $payment.id -or $payment.status -ne 'CAPTURED' -or $payment.signatureVerified -ne $true) {
    throw 'The payment was not captured and signature verified.'
}

$journal = Invoke-PaySphereDemoRequest -Path '/ledger/transactions?sourceType=PAYMENT&size=100' -Headers $staff
$posting = $journal.content | Where-Object { $_.sourceId -eq $payment.id } | Select-Object -First 1
if (-not $posting.id) { throw 'Missing ledger transaction for the captured payment.' }
[long]$debit = 0
[long]$credit = 0
foreach ($entry in $posting.entries) {
    if ($entry.entryType -eq 'DEBIT') { $debit += [long]$entry.amountPaise }
    if ($entry.entryType -eq 'CREDIT') { $credit += [long]$entry.amountPaise }
}
if ($debit -le 0 -or $debit -ne $credit) { throw 'The captured payment ledger posting is out of balance.' }

$refundHeaders = @{
    Authorization = $staff.Authorization
    'Idempotency-Key' = ([guid]::NewGuid().ToString())
}
$refundBody = @{ paymentId = $payment.id; amountPaise = 100; reason = 'Simulator verification' }
$refund = Invoke-PaySphereDemoRequest -Path '/refunds' -Method Post -Headers $refundHeaders -Body $refundBody
$retried = Invoke-PaySphereDemoRequest -Path '/refunds' -Method Post -Headers $refundHeaders -Body $refundBody
if (-not $refund.id -or $refund.status -ne 'PROCESSED' -or $retried.id -ne $refund.id) {
    throw 'The partial refund or its idempotent retry did not match. Set simulator refund mode to NORMAL.'
}

$declinedOrder = Invoke-PaySphereDemoRequest -Path '/orders' -Method Post -Body @{ productCode = $ProductCode }
$declined = Invoke-PaySphereDemoRequest -Path '/simulator/pay' -Method Post -Body @{
    razorpayOrderId = $declinedOrder.razorpayOrderId
    outcome = 'FAILURE'
}
if ($declined.outcome -ne 'FAILURE' -or -not $declined.razorpayPaymentId) {
    throw 'The simulator did not confirm the declined attempt.'
}
$delivery = Invoke-PaySphereDemoRequest -Path '/simulator/webhook' -Method Post -Body @{
    eventType = 'payment.failed'
    paymentId = $declined.razorpayPaymentId
    razorpayOrderId = $declined.razorpayOrderId
    amountPaise = $declinedOrder.amountPaise
}
$failedPayments = Invoke-PaySphereDemoRequest -Path "/payments/order/$($declinedOrder.id)" -Headers $staff
$failed = $failedPayments | Where-Object { $_.razorpayPaymentId -eq $declined.razorpayPaymentId }
if ($delivery.delivered -ne $true -or $failed.status -ne 'FAILED') {
    throw 'The signed failure event did not create a failed payment.'
}

$report = Invoke-PaySphereDemoRequest -Path '/reconciliation/run' -Method Post -Headers $staff
if (-not $report.ranAt) { throw 'Reconciliation did not return a run timestamp.' }
[pscustomobject]@{
    Gateway = $health.gatewayMode
    OrderId = $order.id
    CapturedPaymentId = $payment.id
    SignatureVerified = $payment.signatureVerified
    LedgerTransactionId = $posting.id
    DebitPaise = $debit
    CreditPaise = $credit
    RefundId = $refund.id
    RefundStatus = $refund.status
    DuplicateRefundId = $retried.id
    FailedPaymentId = $failed.id
    FailedPaymentStatus = $failed.status
    ReconciliationProblems = $report.problemsFound
    ReconciliationNewFlags = $report.newFlags
}
