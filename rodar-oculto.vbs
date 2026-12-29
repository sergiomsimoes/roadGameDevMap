Option Explicit

Dim shell, fs, root, nodePath, serverPath, command, result
Set shell = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")

root = fs.GetParentFolderName(WScript.ScriptFullName)
nodePath = WScript.Arguments(0)
serverPath = fs.BuildPath(root, "server.js")
shell.CurrentDirectory = root

' O que o servidor escreve vai para agenda.log, para dar para ver um erro mesmo sem janela.
command = "cmd /c " & Chr(34) & Chr(34) & nodePath & Chr(34) & " " & Chr(34) & serverPath & Chr(34) & " > " & Chr(34) & fs.BuildPath(root, "agenda.log") & Chr(34) & " 2>&1" & Chr(34)
result = shell.Run(command, 0, True)
WScript.Quit result
