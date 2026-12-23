# Local dashboard test accounts

This procedure creates only the two explicitly supplied test accounts in the
disposable local database `slotsync_dev_test`. It does not read `.env`, connect
to Atlas, clear a database, or change existing users. The seed command is
insert-only: accounts with matching roles are left unchanged and an existing
email with a different role causes it to stop.

## Requirements and safety checks

- Run commands from `C:\Users\nalma\Desktop\MERN\SlotSync`.
- The existing local MongoDB container must be running on `127.0.0.1:27018`,
  configured as replica set `rs0`. The bootstrap pins its connection to that
  local host and verifies the returned topology before writing.
- The database name must be exactly `slotsync_dev_test`. Do not point the
  bootstrap or local backend at the Atlas URI or the automated integration
  test database.
- Use new, dedicated test email addresses. The bootstrap never promotes or
  resets an account and will refuse a role mismatch.
- The passwords below are entered at hidden prompts. They are held in the
  current PowerShell process environment only; clear them when finished. Do
  not put passwords in command arguments, source files, shell history, or logs.

## Bootstrap admin and provider accounts

Open PowerShell in the repository root and run:

```powershell
$env:NODE_ENV = 'development'
$env:SLOTSYNC_ALLOW_DEV_BOOTSTRAP = 'true'
$env:MONGO_URI = 'mongodb://127.0.0.1:27018/slotsync_dev_test?replicaSet=rs0&directConnection=true'
$env:DEV_ADMIN_NAME = 'SlotSync Test Admin'
$env:DEV_ADMIN_EMAIL = 'slotsync-admin-test@example.test'
$env:DEV_PROVIDER_NAME = 'SlotSync Test Provider'
$env:DEV_PROVIDER_EMAIL = 'slotsync-provider-test@example.test'

function Set-HiddenEnvironmentSecret([string]$Name, [string]$Prompt) {
    $secure = Read-Host $Prompt -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
        [Environment]::SetEnvironmentVariable(
            $Name,
            [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer),
            'Process'
        )
    }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        $secure.Dispose()
    }
}

Set-HiddenEnvironmentSecret 'DEV_ADMIN_PASSWORD' 'Enter a new test admin password'
Set-HiddenEnvironmentSecret 'DEV_PROVIDER_PASSWORD' 'Enter a new test provider password'
npm --prefix server run seed:dev
```

Choose unique test addresses and passwords that meet the user schema rules.
The password must be at least 8 characters and no more than 72 UTF-8 bytes.
Success output reports only each role and whether it was created or already
present; it does not display credentials.

## Start the backend on port 5001

Use a **new PowerShell window** in the repository root. Do not use the regular
`dev` or `start` scripts for this isolated setup because they load `.env`.
Set local-only connection values explicitly and generate a temporary JWT
secret in memory:

```powershell
$env:NODE_ENV = 'development'
$env:PORT = '5001'
$env:MONGO_URI = 'mongodb://127.0.0.1:27018/slotsync_dev_test?replicaSet=rs0&directConnection=true'
$env:CLIENT_URL = 'http://localhost:5173'
$secretBytes = New-Object byte[] 64
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($secretBytes)
$env:JWT_SECRET = [Convert]::ToBase64String($secretBytes)
[Array]::Clear($secretBytes, 0, $secretBytes.Length)
npm --prefix server run dev:local
```

Keep that window open. The server should report port 5001; check
`http://localhost:5001/api/health`. This starts a fresh process against the
disposable database, not the database used by the automated integration tests.

## Start the frontend

In another PowerShell window at the repository root:

```powershell
$env:VITE_API_URL = 'http://localhost:5001/api'
npm --prefix client run dev -- --host 127.0.0.1 --port 5173
```

Open `http://localhost:5173`. These values make the existing Axios API client
use port 5001; no production environment file is involved.

## Create the provider profile and availability

In a PowerShell window with the backend running, use hidden prompts to log in.
The token remains only in the current PowerShell variable and is not printed:

```powershell
$providerEmail = 'slotsync-provider-test@example.test'
$providerPasswordSecure = Read-Host 'Provider test password' -AsSecureString
$providerPasswordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($providerPasswordSecure)
try {
    $providerPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($providerPasswordPointer)
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($providerPasswordPointer)
    $providerPasswordSecure.Dispose()
}
$providerLogin = Invoke-RestMethod -Method Post -Uri 'http://localhost:5001/api/auth/login' -ContentType 'application/json' -Body (@{ email = $providerEmail; password = $providerPassword } | ConvertTo-Json)
$providerToken = $providerLogin.data.token
Remove-Variable providerPassword

$headers = @{ Authorization = "Bearer $providerToken" }
$profileExists = $true
try {
    $profile = Invoke-RestMethod -Method Get -Uri 'http://localhost:5001/api/providers/me' -Headers $headers
}
catch {
    if ($_.Exception.Response.StatusCode.value__ -ne 404) { throw }
    $profileExists = $false
}
if (-not $profileExists) {
    $profile = Invoke-RestMethod -Method Post -Uri 'http://localhost:5001/api/providers' -Headers $headers -ContentType 'application/json' -Body (@{ businessName = 'SlotSync Test Clinic'; category = 'Healthcare'; description = 'Local dashboard test provider'; timezone = 'Asia/Kolkata' } | ConvertTo-Json)
}
$providerId = if ($profile.data.provider.id) { $profile.data.provider.id } else { $profile.data.id }

$providerTimeZone = [TimeZoneInfo]::FindSystemTimeZoneById('India Standard Time')
$availabilityDate = [TimeZoneInfo]::ConvertTime([DateTimeOffset]::Now, $providerTimeZone).AddDays(1)
$weekday = [int]$availabilityDate.DayOfWeek
$availability = @{
    timezone = 'Asia/Kolkata'
    weeklySchedule = @(@{
        dayOfWeek = $weekday
        windows = @(@{ startTime = '09:00'; endTime = '17:00' })
    })
    exceptions = @()
} | ConvertTo-Json -Depth 6
Invoke-RestMethod -Method Patch -Uri 'http://localhost:5001/api/availability/me' -Headers $headers -ContentType 'application/json' -Body $availability
```

The schedule uses the weekday of tomorrow in the provider's `Asia/Kolkata`
timezone as the recurring local weekday, so the example date is in the
provider's timezone.
The provider can create a service in the Provider dashboard, or use:

```powershell
$service = Invoke-RestMethod -Method Post -Uri 'http://localhost:5001/api/services' -Headers $headers -ContentType 'application/json' -Body (@{ name = 'Test consultation'; description = 'Local-only dashboard test'; durationMinutes = 30; priceMinor = 1000; currency = 'INR' } | ConvertTo-Json)
```

After creating a service, check slots as a customer using the provider and
service IDs and a future date:

```powershell
$customerEmail = Read-Host 'Customer test email'
$customerPasswordSecure = Read-Host 'Customer test password' -AsSecureString
$customerPasswordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($customerPasswordSecure)
try {
    $customerPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($customerPasswordPointer)
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($customerPasswordPointer)
    $customerPasswordSecure.Dispose()
}
$customerLogin = Invoke-RestMethod -Method Post -Uri 'http://localhost:5001/api/auth/login' -ContentType 'application/json' -Body (@{ email = $customerEmail; password = $customerPassword } | ConvertTo-Json)
$customerToken = $customerLogin.data.token
Remove-Variable customerPassword
Invoke-RestMethod -Method Get -Uri "http://localhost:5001/api/availability/slots?providerId=$providerId&serviceId=$($service.data.service.id)&date=$($availabilityDate.ToString('yyyy-MM-dd'))" -Headers @{ Authorization = "Bearer $customerToken" }
```

The slot endpoint is customer-only. This request logs in the test customer
with a hidden password prompt before fetching future slots.

## Test all dashboard logins

Create a customer using the public registration page or existing customer
account. Public signup creates customer accounts only; do not send a `role`
field. Log in to the frontend with each account to test the matching dashboard:

- Customer: the email/password used for customer registration; dashboard path
  `/dashboard/customer`.
- Provider: `slotsync-provider-test@example.test` and the hidden
  `DEV_PROVIDER_PASSWORD`; dashboard path `/dashboard/provider`.
- Administrator: `slotsync-admin-test@example.test` and the hidden
  `DEV_ADMIN_PASSWORD`; dashboard path `/dashboard/admin`.

The provider test account must create its provider profile and availability
before its dashboard can load provider-specific data. Admin authorization is
based on the database role, not a role claim supplied by the browser.

To confirm the admin API using a hidden password prompt:

```powershell
$adminPasswordSecure = Read-Host 'Admin test password' -AsSecureString
$adminPasswordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($adminPasswordSecure)
try {
    $adminPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($adminPasswordPointer)
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($adminPasswordPointer)
    $adminPasswordSecure.Dispose()
}
$adminLogin = Invoke-RestMethod -Method Post -Uri 'http://localhost:5001/api/auth/login' -ContentType 'application/json' -Body (@{ email = 'slotsync-admin-test@example.test'; password = $adminPassword } | ConvertTo-Json)
$adminToken = $adminLogin.data.token
Remove-Variable adminPassword
Invoke-RestMethod -Method Get -Uri 'http://localhost:5001/api/admin/dashboard' -Headers @{ Authorization = "Bearer $adminToken" }
```

Avoid printing tokens or password variables. When testing is finished, close PowerShell windows that
hold these process environment variables and session tokens.

## Limits

- `seed:dev` creates only the explicitly configured admin and provider users.
- It does not create provider profiles; use the authenticated provider API
  above.
- The current admin API can list users, providers and appointments and toggle
  provider active state. It has no user creation or role-promotion operation.
- The bootstrap has not been run as part of implementation or automated tests.
