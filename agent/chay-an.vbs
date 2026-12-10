' Chay dong-bo-mita.exe an (khong hien cua so)
Set fso = CreateObject("Scripting.FileSystemObject")
d = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run """" & d & "\dong-bo-mita.exe"" chay", 0, False
