using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.Win32.SafeHandles;

namespace PatrolSetup {
  public sealed class ManagedRollback {
    public string Folder, Owner, Version, OwnershipHash;
  }

  internal sealed partial class Setup {
    private static string PreviousSlot(string target){return target+".previous-managed";}
    private static string RetiringSlot(string target){return target+".retiring-managed";}

    private static ManagedRollback Remember(Installation old,string folder){
      return new ManagedRollback{Folder=folder,Owner=old.Owner,Version=old.Version,OwnershipHash=old.OwnershipHash};
    }

    private static ManagedRollback Relocate(ManagedRollback r,string folder){
      return new ManagedRollback{Folder=folder,Owner=r.Owner,Version=r.Version,OwnershipHash=r.OwnershipHash};
    }

    private static Installation RollbackIdentity(Installation now,ManagedRollback row,string path){
      Need(row!=null&&Same(row.Folder,path)&&Same(Canonical(row.Folder),path)&&
           row.Owner==now.Owner&&Regex.IsMatch(row.OwnershipHash??"",@"^[a-f0-9]{64}$")&&
           Order(row.Version).CompareTo(Order(now.Version))<=0,
           "回退目录的受管记录无法核实，保留所有原文件。");
      return new Installation{Product=Product,Path=now.Path,Owner=row.Owner,Version=row.Version,
        OwnershipHash=row.OwnershipHash};
    }

    private Ownership CheckedRollback(Installation now,ManagedRollback row,string folder){
      var claim=RollbackIdentity(now,row,folder);
      var owned=VerifyOwned(claim,folder);
      foreach(var e in owned.Files){
        Need(!Regex.IsMatch(e.Name,@"(?:^|\\)(?:PatrolBackups|userData|accounts|saves|profiles)(?:\\|$)|\.(?:mv\.db|trace\.db|log)$",RegexOptions.IgnoreCase),
          "回退目录发现存档或非程序数据，保留所有原文件。");
        ProbeOwnedFile(Under(folder,e.Name));
      }
      ProbeOwnedFile(Join(folder,Marker));
      return owned;
    }

    private static void ProbeOwnedFile(string file){
      Chain(Parent(file),true);Plain(file,false,true);
      using(var handle=CreateFileW(file,0,3,IntPtr.Zero,3,0x00200000,IntPtr.Zero)){
        Need(!handle.IsInvalid,"较早回退的文件无法核实。");
        Identify(handle,file);
      }
    }

    private void VerifyRecordedLink(Installation who){
      Chain(Canonical(desktop),true);
      Need(who.Link!=null&&Same(Parent(who.Link),desktop)&&Hash(who.Link)==who.LinkHash,
        "桌面快捷方式无法核实，保留原文件。");
      var link=ReadLink(who.Link);
      Need(link!=null&&Same(link.Target,Join(who.Path,GameExe))&&link.Description=="Patrol 3 installer "+who.Owner,
        "桌面快捷方式未指向已核实的新程序，保留原文件。");
    }

    private bool MatchingInstalledPayload(Ownership old){
      // Old setups did not store the ZIP signature. Compare the installed manifest to the actual embedded
      // game files; installer-managed metadata is not an entry in the distro ZIP. No files are written.
      var expected=old.Files.ToDictionary(f=>f.Name,f=>f.Sha256,StringComparer.OrdinalIgnoreCase);
      if(!expected.Remove(@"resources\managed-install.json"))return false;
      using(var payload=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload")){
        Need(payload!=null&&Hash(payload)==payloadHash,"安装包内容未通过 SHA-256 核验。");
        payload.Position=0;
        using(var z=new ZipArchive(payload,ZipArchiveMode.Read,false)){
          foreach(var e in z.Entries){
            var name=e.FullName.Replace('\\','/');
            if(name.EndsWith("/"))continue;
            if(!name.StartsWith("Patrol-3/",StringComparison.Ordinal))return false;
            var relative=name.Substring(9).Replace('/','\\');
            string sum;
            if(!expected.TryGetValue(relative,out sum))return false;
            using(var file=e.Open())if(Hash(file)!=sum)return false;
            expected.Remove(relative);
          }
        }
      }
      return expected.Count==0;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct ManagedDisposition { internal byte DeleteFile; }

    [DllImport("kernel32.dll",SetLastError=true)]
    [return:MarshalAs(UnmanagedType.Bool)]
    private static extern bool SetFileInformationByHandle(SafeFileHandle handle,int infoClass,
      ref ManagedDisposition disposition,uint size);

    private static void RemoveManagedEntry(string file,string digest,bool directory){
      var pins=new List<SafeFileHandle>();
      try{
        PinDirectories(Parent(file),pins);
        Plain(file,directory,true);
        const uint DELETE=0x00010000,GENERIC_READ=0x80000000,FILE_READ_ATTRIBUTES=0x00000080;
        const uint OPEN_EXISTING=3,OPEN_REPARSE_POINT=0x00200000,BACKUP_SEMANTICS=0x02000000;
        using(var handle=CreateFileW(file,DELETE|(directory?FILE_READ_ATTRIBUTES:GENERIC_READ),1,IntPtr.Zero,
          OPEN_EXISTING,OPEN_REPARSE_POINT|(directory?BACKUP_SEMANTICS:0),IntPtr.Zero)){
          Need(!handle.IsInvalid,"较早回退有锁定或不可写的文件，停止清理。");
          var disposition=new ManagedDisposition{DeleteFile=1};
          if(directory){
            OriginalPath(handle,file);
            FileIdentity attrs;
            Need(GetFileInformationByHandle(handle,out attrs)&&
                 (attrs.Attributes&(uint)(FileAttributes.Directory|FileAttributes.ReparsePoint))==(uint)FileAttributes.Directory&&
                 !Directory.EnumerateFileSystemEntries(file).Any(),"较早回退目录还有内容，未清理该目录。");
            Need(SetFileInformationByHandle(handle,4,ref disposition,1),"无法清理已核实的空回退目录。");
          }else{
            Identify(handle,file);
            using(var read=new FileStream(handle,FileAccess.Read)){
              Need(Hash(read)==digest,"清理前文件已发生变化，停止清理且保留该文件。");
              Need(SetFileInformationByHandle(handle,4,ref disposition,1),"无法清理已核实的受管文件。");
            }
          }
        }
      }finally{foreach(var p in pins)p.Dispose();}
    }

    private void RemoveRetiredRollback(Installation now){
      string folder=RetiringSlot(now.Path);
      var obsolete=now.PendingPrune;
      var m=CheckedRollback(now,obsolete,folder);
      var dirs=new HashSet<string>(StringComparer.OrdinalIgnoreCase){folder};
      foreach(var e in m.Files){
        string file=Under(folder,e.Name);
        for(string d=Parent(file);!Same(d,folder);d=Parent(d))dirs.Add(d);
        RemoveManagedEntry(file,e.Sha256,false);
      }
      RemoveManagedEntry(Join(folder,Marker),obsolete.OwnershipHash,false);
      foreach(string d in dirs.OrderByDescending(x=>x.Length))RemoveManagedEntry(d,null,true);
      Need(Attributes(folder)==null,"较早回退目录未能完全清理。");
    }

    private void FinalizeRollbackLedger(Installation now){
      string temp=Join(state,"install-retention-"+NewId()+".tmp");
      now.PendingPrune=null;
      NewFile(temp,Utf8.GetBytes(json.Serialize(now)+"\n"));
      ReplaceFile(temp,Record,true);
    }
  }
}
