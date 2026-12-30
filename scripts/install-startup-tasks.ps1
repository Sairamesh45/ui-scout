$ErrorActionPreference = 'Stop'
$workspace = 'C:\Projects\UI Scout'
$runLevel = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
$trigger = New-ScheduledTaskTrigger -AtLogOn
$vault = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument '/d /c "C:\Projects\UI Scout\scripts\start-design-vault.cmd"'
Register-ScheduledTask -TaskName 'Design Vault Local App' -Action $vault -Trigger $trigger -Principal $runLevel -Description 'Starts the local Design Vault server at user logon.' -Force | Out-Null
Get-ScheduledTask -TaskName 'Design Vault Local App' | Select-Object TaskName,State
