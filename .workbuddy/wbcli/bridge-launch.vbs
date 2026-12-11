' 隐藏启动 WorkBuddy CLI 桥。
'
' 为什么用 VBS 而不是 start / Start-Process：
'   桥要活得比启动器久。start /b 会被父控制台关闭带走，Start-Process 在部分环境下
'   创建失败又静默不报错。WScript.Shell.Run(..., 0, False) 的进程完全独立，
'   父进程退出、控制台关闭都不影响它。
'
' 为什么这里不做 > 重定向：
'   实测父进程 stdout 一旦被重定向到文件，桥拉起的子 CLI 会直接 exit code 5（起不来）。
'   日志由桥自己写：<仓库>\.logs\bridge.log
'
' 用法：cscript //nologo bridge-launch.vbs [port]

Option Explicit

Dim shell, fso, root, port, node, bridge, cmdline, q

Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

root = fso.GetParentFolderName(fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName)))
' 脚本在 .workbuddy\wbcli 下，上溯三层即仓库根

port = "8787"
If WScript.Arguments.Count > 0 Then
  If IsNumeric(WScript.Arguments(0)) Then port = CStr(CLng(WScript.Arguments(0)))
End If

node = "C:\Program Files\nodejs\node.exe"
bridge = root & "\.workbuddy\wbcli\bridge.mjs"

If Not fso.FileExists(node) Then
  WScript.Echo "[FAIL] node.exe not found: " & node
  WScript.Quit 1
End If
If Not fso.FileExists(bridge) Then
  WScript.Echo "[FAIL] bridge.mjs not found: " & bridge
  WScript.Quit 1
End If

q = Chr(34)
cmdline = q & node & q & " " & q & bridge & q & " --port " & port

shell.CurrentDirectory = root
On Error Resume Next
shell.Run cmdline, 0, False
If Err.Number <> 0 Then
  WScript.Echo "[FAIL] cannot launch bridge: " & Err.Description
  WScript.Quit 1
End If
On Error GoTo 0

WScript.Echo "[i] bridge launching in background, log: " & root & "\.logs\bridge.log"
WScript.Quit 0
