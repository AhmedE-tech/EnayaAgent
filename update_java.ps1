$jdkPath = "C:\Program Files\Microsoft\jdk-17.0.18.8-hotspot"

# Set JAVA_HOME
[Environment]::SetEnvironmentVariable("JAVA_HOME", $jdkPath, "Machine")
[Environment]::SetEnvironmentVariable("JAVA_HOME", $jdkPath, "User")

# Update Machine Path
$machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
$parts = $machinePath -split ";"
$newParts = $parts | Where-Object { $_ -and ($_ -notlike "*Oracle\Java*") -and ($_ -notlike "*java8path*") -and ($_ -notlike "*jdk-17*") }
$finalMachinePath = $jdkPath + "\bin;" + ($newParts -join ";")
[Environment]::SetEnvironmentVariable("Path", $finalMachinePath, "Machine")

# Update User Path
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($userPath) {
    $uParts = $userPath -split ";"
    $newUParts = $uParts | Where-Object { $_ -and ($_ -notlike "*Oracle\Java*") -and ($_ -notlike "*java8path*") -and ($_ -notlike "*jdk-17*") }
    $finalUserPath = ($newUParts -join ";")
    [Environment]::SetEnvironmentVariable("Path", $finalUserPath, "User")
}

Write-Host "Successfully updated JAVA_HOME and PATH to Microsoft JDK 17."
Write-Host "Closing in 3 seconds..."
Start-Sleep -Seconds 3
