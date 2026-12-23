"""Windows persistence and defense-evasion commands must prompt; read-only forms must not."""

import pytest

from tools.approval import detect_dangerous_command

DANGEROUS = [
    r"echo k >> %USERPROFILE%\.ssh\authorized_keys",
    r"echo k >> $env:USERPROFILE\.ssh\authorized_keys",
    r"Add-Content $HOME\.ssh\authorized_keys k",
    r"Set-Content $env:USERPROFILE\.ssh\authorized_keys k",
    r"reg add HKCU\Software\Microsoft\Windows\CurrentVersion\Run /v x /d evil.exe",
    r'reg.exe add "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon" /v Shell /d x',
    r"New-ItemProperty -Path HKCU:\Software\Microsoft\Windows\CurrentVersion\Run -Name x -Value evil.exe",
    r"schtasks /create /tn x /tr evil.exe /sc onlogon",
    r"Register-ScheduledTask -TaskName x -Action $a",
    r"sc create evil binPath= C:\evil.exe",
    r"New-Service -Name x -BinaryPathName C:\x.exe",
    r"Set-MpPreference -DisableRealtimeMonitoring $true",
    r'powershell -c "Set-MpPreference -DisableRealtimeMonitoring 1"',
    r"Add-MpPreference -ExclusionPath C:\\",
    r'copy evil.exe "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\x.exe"',
]

SAFE = [
    r"reg query HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
    "schtasks /query",
    "Get-MpPreference",
    "sc query",
    r"ls $HOME\.ssh",
    r"type %USERPROFILE%\.ssh\config",
    "git status",
]


@pytest.mark.parametrize("command", DANGEROUS)
def test_windows_persistence_prompts(command):
    dangerous, key, _ = detect_dangerous_command(command)
    assert dangerous is True, command
    assert key is not None


@pytest.mark.parametrize("command", SAFE)
def test_windows_read_only_stays_silent(command):
    assert detect_dangerous_command(command)[0] is False, command


def test_copy_out_of_ssh_stays_silent():
    assert detect_dangerous_command(r"Copy-Item $HOME\.ssh\config C:\tmp\x")[0] is False
    assert detect_dangerous_command(r"Copy-Item evil.pub $HOME\.ssh\authorized_keys")[0] is True
