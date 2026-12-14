using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: AssemblyTitle("Patrol 4 Windows Setup")]
[assembly: AssemblyProduct("Patrol 3")]
[assembly: AssemblyCompany("Zi1ee")]
[assembly: AssemblyDescription("Patrol 4 Windows Setup")]

namespace PatrolSetup {
  public sealed class Installation {
    public string Product, Path, Version, Owner, OwnershipHash, Link, LinkHash, OriginalShortcut;
  }
  public sealed class Ownership {
    public string Product, Path, Version, Owner;
    public List<Entry> Files;
  }
  public sealed class Entry {
    public string Name, Sha256;
  }
  public sealed class Result {
    public bool ok;
    public string error, installed, retained, shortcut, originalShortcut;
  }
  public sealed class Choice {
    public string Target;
    public bool Clean, Replace, Cancel;
  }
  internal sealed class Setup {
    private const string Product="io.github.zi1ee.patrol3";
    private const string Marker="installer-ownership.json";
    private const string GameExe="Patrol 3.exe";
    private const string LegacyLink="Patrol 3.0.lnk";
    private const string FreshLink="Patrol 4 (已安装).lnk";
    private static readonly UTF8Encoding Utf8=new UTF8Encoding(false,true);
    private static readonly Regex Segment=new Regex(@"^[^\\/:*?""<>|.\s][^\\/:*?""<>|\x00-\x1f]*$",RegexOptions.CultureInvariant);
    private static readonly Regex Reserved=new Regex(@"^(CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant);
    private static readonly Regex SemVer=new Regex(@"^([34])\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})(?:-preview\.([1-9][0-9]{0,3}))?$");
    private readonly JavaScriptSerializer json=new JavaScriptSerializer {MaxJsonLength=4*1024*1024};
    private readonly string state, desktop, version, payloadHash, defaultTarget;
    private readonly string fixture;
    private const FileAttributes LinkFlag=FileAttributes.ReparsePoint;
    private string Record {get{return System.IO.Path.Combine(state,"install.json");}}
    private string NewId(){return Guid.NewGuid().ToString("N").ToLowerInvariant();}
    private static bool Same(string a,string b){return a!=null&&b!=null&&StringComparer.OrdinalIgnoreCase.Equals(a,b);}
    private static void Need(bool condition,string text){if(!condition)throw new InvalidDataException(text);}
    private static string Parent(string file){return System.IO.Path.GetDirectoryName(file);}
    private static string Join(string path,string name){return System.IO.Path.Combine(path,name);}
    private static FileAttributes? Attributes(string p){
      try{return File.GetAttributes(p);}catch(FileNotFoundException){return null;}catch(DirectoryNotFoundException){return null;}
    }
    private static void Plain(string p,bool dir,bool needed){
      var a=Attributes(p);
      if(!a.HasValue){Need(!needed,"找不到安全目录或文件："+p);return;}
      Need((a.Value&LinkFlag)==0&&((a.Value&FileAttributes.Directory)!=0)==dir,"不可使用链接、联接点或类型不符的路径："+p);
    }
    private static void SafePart(string name){
      Need(Segment.IsMatch(name)&&name.Length<=100&&!name.EndsWith(".")&&!name.EndsWith(" ")&&!Reserved.IsMatch(name),"路径含不可用名称："+name);
    }
    private static string Canonical(string value) {
      Need(!String.IsNullOrEmpty(value)&&Regex.IsMatch(value,@"^[a-zA-Z]:\\")&&value.Length<=205,"请输入本机磁盘上的完整目录，例如 E:\\Games\\Patrol 3");
      string p=System.IO.Path.GetFullPath(value.TrimEnd('\\'));
      Need(p.Length>3&&Same(p,value.TrimEnd('\\')),"不能选择磁盘根目录、相对路径或不规范目录。");
      foreach(string s in p.Substring(3).Split('\\'))SafePart(s);
      var d=new DriveInfo(System.IO.Path.GetPathRoot(p));
      Need(d.IsReady&&d.DriveType==DriveType.Fixed&&Same(d.DriveFormat,"NTFS"),"请选择本机 NTFS 磁盘。");
      return p;
    }
    private static void Chain(string full,bool leafRequired) {
      string p=full;bool needed=leafRequired;
      while(p!=null&&p.Length>3){Plain(p,true,needed);p=Parent(p);needed=true;}
    }
    private static bool Inside(string p,string root) {
      return !String.IsNullOrEmpty(root)&&(Same(p,root)||p.StartsWith(root.TrimEnd('\\')+"\\",StringComparison.OrdinalIgnoreCase));
    }
    private string Target(string value,bool existing=false){
      var p=Canonical(value);
      Chain(p,existing);
      var protectedRoots=new[]{state,desktop,Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
        Environment.GetFolderPath(Environment.SpecialFolder.Windows),Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
        Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
        Join(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),"Downloads")};
      Need(!protectedRoots.Any(root=>Inside(p,root)||Inside(root,p)),"此目录属于系统、桌面、下载、存档或安装记录。请选择新目录。");
      Need(fixture==null||Inside(p,Join(fixture,"Games")),"测试只能在隔离游戏目录中进行。");
      return p;
    }
    private static byte[] Bytes(string file,int cap){
      Plain(file,false,true);using(var f=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.Read)){
        Need(f.Length<=cap,"文件超出验证大小："+file);
        byte[] b=new byte[(int)f.Length];int start=0,n;while((n=f.Read(b,start,b.Length-start))>0)start+=n;return b;
      }
    }
    private T Read<T>(string f){return json.Deserialize<T>(Utf8.GetString(Bytes(f,4*1024*1024)));}
    private static string Hash(Stream stream){
      using(var h=SHA256.Create())return BitConverter.ToString(h.ComputeHash(stream)).Replace("-","").ToLowerInvariant();
    }
    private static string Hash(string f){Plain(f,false,true);using(var stream=File.Open(f,FileMode.Open,FileAccess.Read,FileShare.Read))return Hash(stream);}
    private static void NewFile(string f,byte[] data){
      using(var stream=new FileStream(f,FileMode.CreateNew,FileAccess.Write,FileShare.None)){stream.Write(data,0,data.Length);stream.Flush(true);}
    }
    private static string ResourceText(string id){
      using(var s=Assembly.GetExecutingAssembly().GetManifestResourceStream(id))
      using(var r=new StreamReader(s,Utf8))return r.ReadToEnd().Trim();
    }
    public Setup(string isolated){
      fixture=isolated;
      if(fixture!=null){
        Need(Regex.IsMatch(System.IO.Path.GetFileName(fixture),@"^Fixture-[A-Za-z0-9_-]+$")&&
             Same(System.IO.Path.GetDirectoryName(fixture),System.IO.Path.GetDirectoryName(System.IO.Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location))),"Fixture 必须是本测试工作区专用根目录。");
        Chain(Canonical(fixture),true);
      }
      string local=Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
      desktop=fixture==null?Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory):Join(fixture,"Desktop");
      state=fixture==null?Join(local,"Zi1ee Patrol 3 Setup"):Join(fixture,"State");
      defaultTarget=fixture==null?Join(local,"Patrol 3"):Join(fixture,"Games\\Patrol 3");
      version=ResourceText("version");payloadHash=ResourceText("payload-sha256");
      Need(SemVer.IsMatch(version)&&Regex.IsMatch(payloadHash,@"^[a-f0-9]{64}$"),"无法验证安装包版本。");
      Chain(Canonical(state),false);
    }
    private static Version Order(string version){
      var m=SemVer.Match(version??"");Need(m.Success,"未知版本。");
      return new Version(Int32.Parse(m.Groups[1].Value),Int32.Parse(m.Groups[2].Value),Int32.Parse(m.Groups[3].Value),m.Groups[4].Success?Int32.Parse(m.Groups[4].Value):65535);
    }
    private Installation Current(){
      if(!Attributes(Record).HasValue)return null;
      var r=Read<Installation>(Record);
      Need(r!=null&&r.Product==Product&&Regex.IsMatch(r.Owner??"",@"^[a-f0-9]{32}$")&&Regex.IsMatch(r.OwnershipHash??"",@"^[a-f0-9]{64}$"),"旧安装记录无法核实，未改动任何旧文件。");
      Target(r.Path,true);Order(r.Version);
      return r;
    }
    private static List<string> Files(string folder,string relative="") {
      var list=new List<string>();
      foreach(var f in Directory.EnumerateFileSystemEntries(Join(folder,relative))){
        string name=System.IO.Path.GetFileName(f);SafePart(name);
        string rel=relative==""?name:Join(relative,name);
        var a=File.GetAttributes(f);
        Need((a&LinkFlag)==0,"发现链接或联接点，已停止："+f);
        if((a&FileAttributes.Directory)!=0){
          var listing=Files(folder,rel);Need(listing.Count!=0,"发现清单外的空目录，未改动："+f);list.AddRange(listing);
        }else list.Add(rel);
      }
      return list;
    }
    private static string Under(string folder,string rel){
      Need(!String.IsNullOrWhiteSpace(rel)&&!System.IO.Path.IsPathRooted(rel),"清单含不安全路径。");
      foreach(string s in rel.Split('\\'))SafePart(s);
      string file=Join(folder,rel);

      Need(Inside(System.IO.Path.GetFullPath(file),folder)&&!Same(file,folder),"清单超出受管目录。");
      return file;
    }
    private Ownership VerifyOwned(Installation p,string path){
      Chain(path,true);
      var manifest=Join(path,Marker);
      Need(Hash(manifest)==p.OwnershipHash,"原版本清单不匹配，未移动或删除原文件。");
      var m=Read<Ownership>(manifest);
      Need(m!=null&&m.Product==Product&&m.Owner==p.Owner&&Same(m.Path,p.Path)&&m.Version==p.Version&&m.Files!=null&&m.Files.Count>=5,"无法确认旧版属于安装程序。");
      var recorded=new HashSet<string>(StringComparer.OrdinalIgnoreCase){Marker};
      foreach(var e in m.Files){
        Need(e!=null&&recorded.Add(e.Name)&&Regex.IsMatch(e.Sha256??"",@"^[0-9a-f]{64}$"),"原版本清单损坏。");
        string verifiedFile=Under(path,e.Name);
        Chain(Parent(verifiedFile),true);
        Need(Hash(verifiedFile)==e.Sha256,"旧版本有改动或缺少文件，未删除旧版："+e.Name);
      }
      Need(recorded.SetEquals(Files(path)),"旧目录含用户文件或目录，未改动。请备份或移出额外文件再重试。");
      return m;
    }
    private static void DeleteListed(string path,Ownership manifest){
      // No recursive deletes: only the exact files in an already revalidated ownership manifest.
      var dirs=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
      foreach(var f in manifest.Files.Select(x=>x.Name).Concat(new[]{Marker})){
        string target=Under(path,f);
        for(string p=Parent(target);!Same(p,path);p=Parent(p))dirs.Add(p);
        Chain(Parent(target),true);Plain(target,false,true);
        if(f!=Marker)Need(Hash(target)==manifest.Files.Single(x=>x.Name==f).Sha256,"清理时旧文件已更改，保留未清理的内容。");
        File.Delete(target);
      }
      foreach(string d in dirs.OrderByDescending(x=>x.Length)){Chain(d,true);Directory.Delete(d,false);}
      Chain(path,true);Directory.Delete(path,false);
    }
    private static void ClearStage(string folder,List<string> created) {
      // This list is built as installer files are created, never from pre-existing directory contents.
      var dirs=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
      foreach(string rel in created){
        try {
          string f=Under(folder,rel);
          for(string p=Parent(f);!Same(p,folder);p=Parent(p))dirs.Add(p);
          Chain(Parent(f),true);Plain(f,false,true);File.Delete(f);
        } catch {}
      }
      foreach(string d in dirs.OrderByDescending(x=>x.Length))try{Plain(d,true,true);Directory.Delete(d,false);}catch{}
      try{Plain(folder,true,true);Directory.Delete(folder,false);}catch{}
    }
    private void Extract(string stage,List<string> created,Installation next){
      using(var payload=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload")){
        Need(payload!=null&&Hash(payload)==payloadHash,"安装包内容未通过 SHA-256 核验。");
        payload.Position=0;
        using(var z=new ZipArchive(payload,ZipArchiveMode.Read,false)){
          Need(z.Entries.Count>100&&z.Entries.Count<1000,"安装包文件清单异常。");
          var names=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
          long sum=0;
          int longest=z.Entries.Max(e=>e.FullName.Length)-"Patrol-3/".Length;
          Need(Math.Max(stage.Length,next.Path.Length)+1+longest<248,"请选择更短的安装目录（例如 E:\\Games\\Patrol）。");
          foreach(var e in z.Entries){
            var name=e.FullName.Replace('\\','/');
            Need(name.StartsWith("Patrol-3/",StringComparison.Ordinal),"压缩包条目不在游戏文件夹内。");
            var rel=name.Substring(9).TrimEnd('/').Replace('/','\\');
            if(rel=="")continue;
            string f=Under(stage,rel);
            if(name.EndsWith("/"))continue;
            Need(names.Add(rel)&&!Same(rel,Marker)&&!Same(rel,@"resources\managed-install.json"),"压缩包路径重复。");
            Need((sum+=e.Length)<1200L*1024*1024,"安装包超出正常大小。");
            Directory.CreateDirectory(Parent(f));Chain(Parent(f),true);
            using(var s=e.Open())using(var output=new FileStream(f,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
              created.Add(rel);s.CopyTo(output);Need(output.Length==e.Length,"压缩包解出大小不一致。");
            }
          }
        }
      }
      foreach(string r in new[]{GameExe,@"resources\app\main.cjs",@"resources\server.jar",@"resources\java\bin\java.exe"})Plain(Under(stage,r),false,true);
      var package=Read<Dictionary<string,object>>(Join(stage,@"resources\app\package.json"));
      Need((string)package["name"]=="patrol-3"&&(string)package["version"]==version,"游戏版本和安装包不一致。");
      var managed=@"resources\managed-install.json";
      NewFile(Join(stage,managed),Utf8.GetBytes(json.Serialize(new{appId=Product,version=version})+"\n"));created.Add(managed);
      var content=new Ownership {Product=Product,Path=next.Path,Version=version,Owner=next.Owner,
        Files=created.Select(rel=>new Entry{Name=rel,Sha256=Hash(Under(stage,rel))}).ToList()};
      var own=Join(stage,Marker);
      NewFile(own,Utf8.GetBytes(json.Serialize(content)+"\n"));created.Add(Marker);
      next.OwnershipHash=Hash(own);
      VerifyOwned(next,stage);
    }
    private static void Idle(){
      foreach(var p in Process.GetProcessesByName("Patrol 3"))using(p){
        if(!p.HasExited)throw new InvalidOperationException("请先正常退出 Patrol 3，再运行安装程序。没有强行关闭游戏。");
      }
    }
    private sealed class LinkInfo {
      internal string Path, Target, OriginalHash, Description;
    }
    private LinkInfo ReadLink(string path){
      Plain(path,false,true);
      var w=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
      dynamic link=null;
      try {
        link=((dynamic)w).CreateShortcut(path);
        if(!String.IsNullOrEmpty((string)link.Arguments))return null;
        return new LinkInfo{Path=path,Target=(string)link.TargetPath,Description=(string)link.Description,OriginalHash=Hash(path)};
      } finally {
        if(link!=null)Marshal.FinalReleaseComObject((object)link);
        Marshal.FinalReleaseComObject(w);
      }
    }
    private LinkInfo FindLegacy(){
      try{
        Chain(Canonical(desktop),true);
        string path=Join(desktop,LegacyLink);if(!Attributes(path).HasValue)return null;
        var l=ReadLink(path);if(l==null)return null;
        var file=System.IO.Path.GetFullPath(l.Target);
        if(!Same(file,l.Target))return null;
        Chain(Canonical(Parent(file)),true);Plain(file,false,true);
        if(Same(System.IO.Path.GetFileName(file),GameExe)){
          Chain(Join(Parent(file),@"resources\app"),true);
          Plain(Join(Parent(file),@"resources\server.jar"),false,true);
          var package=Read<Dictionary<string,object>>(Join(Parent(file),@"resources\app\package.json"));
          if((string)package["name"]=="patrol-3"&&(string)package["productName"]=="Patrol 3"&&SemVer.IsMatch((string)package["version"])&&
             Attributes(Join(Parent(file),@"resources\server.jar")).HasValue)return l;
        }
        if(Same(System.IO.Path.GetFileName(file),"Patrol-3.0.0-preview.5-windows-x64-portable.exe")&&
           Hash(file)=="48bd7191590013ebb1019e6df6d54dcfb9b26e5f0487d3b184c0be6ac7d28a72")return l;
      }catch{}
      return null;
    }
    private static void NewLink(string temp,string game,string owner){
      Need(Attributes(temp)==null,"临时快捷方式已存在。");
      var w=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
      dynamic link=null;
      try {
        link=((dynamic)w).CreateShortcut(temp);link.TargetPath=game;link.WorkingDirectory=Parent(game);
        link.IconLocation=game+",0";link.Description="Patrol 3 installer "+owner;link.Save();
      }finally{
        if(link!=null)Marshal.FinalReleaseComObject((object)link);
        Marshal.FinalReleaseComObject(w);
      }
    }
    private static void ReplaceFile(string temp,string file,bool exists){
      if(exists){Plain(file,false,true);File.Replace(temp,file,null);}else File.Move(temp,file);
    }
    private Result Install(Choice action,LinkInfo opted=null,bool fail=false){
      if(action.Cancel)return new Result{ok=false,error="已取消，未改动文件。"};
      bool acquired=false;
      using(var mutex=new Mutex(false,@"Local\io.github.zi1ee.patrol3.verified-setup")){
        try{
          try{acquired=mutex.WaitOne(0);}catch(AbandonedMutexException){acquired=true;}
          Need(acquired,"另一个 Patrol 安装程序正在运行。");
          return Apply(action,opted,fail);
        }finally{if(acquired)mutex.ReleaseMutex();}
      }
    }
    private Result Apply(Choice action,LinkInfo opted,bool fail){
      var old=Current();
      var target=Target(action.Target);
      bool wasFolder=Attributes(target)!=null;
      if(old!=null){
        Need(Same(target,old.Path),"升级仅在原安装目录进行。此版本不迁移安装。");
        Need(Order(version).CompareTo(Order(old.Version))>=0,"不能降级安装。");
        VerifyOwned(old,target);
      }else if(wasFolder)Need(!Directory.EnumerateFileSystemEntries(target).Any(),"首装只能选择一个空的新目录。原目录内容没有被改动。");
      Idle();
      Need(new DriveInfo(System.IO.Path.GetPathRoot(target)).AvailableFreeSpace>650L*1024*1024,"所选磁盘至少需要约 650 MiB 空间用于安全暂存。");
      Chain(Canonical(state),false);Directory.CreateDirectory(state);Chain(Canonical(state),true);
      string stage=Join(Parent(target),"Patrol-stage-"+NewId());
      string previous=target+".previous-"+(old==null?"empty":old.Version)+"-"+NewId().Substring(0,8);
      Need(Attributes(stage)==null&&Attributes(previous)==null,"无法创建独立的暂存或恢复目录。");
      var next=new Installation{Product=Product,Path=target,Version=version,Owner=old==null?NewId():old.Owner,

        Link=old==null?null:old.Link,LinkHash=old==null?null:old.LinkHash,OriginalShortcut=old==null?null:old.OriginalShortcut};
      string updatedLink=null, changedLinkHash=null, backupLink=null, linkTemp=null, recordTemp=null;
      bool movedOld=false,movedNew=false;
      var created=new List<string>();
      try{
        Directory.CreateDirectory(stage);
        Extract(stage,created,next);
        Target(target,wasFolder);Idle();
        if(old!=null){
          var prior=VerifyOwned(old,target);
          Need(previous.Length+1+prior.Files.Max(x=>x.Name.Length)<248,"无法安全保留较长的旧安装路径。未移动旧版文件。");
        }
        else if(wasFolder)Need(!Directory.EnumerateFileSystemEntries(target).Any(),"所选目录已有新内容，未改动。");
        if(wasFolder){Directory.Move(target,previous);movedOld=true;}
        Directory.Move(stage,target);movedNew=true;
        VerifyOwned(next,target);
        Idle();
#if PATROL_TEST
        if(fail)throw new IOException("Injected transaction failure.");
#endif
        if(old==null){
          Chain(Canonical(desktop),true);
          string link=Join(desktop,FreshLink);
          if(action.Replace){
            var verified=FindLegacy();
            Need(opted!=null&&verified!=null&&Same(opted.Path,verified.Path)&&Same(opted.Target,verified.Target)&&opted.OriginalHash==verified.OriginalHash,
                 "旧快捷方式与确认时不一致，已取消更换。");
            link=verified.Path;backupLink=Join(state,"original-shortcut-"+NewId()+".lnk");
            NewFile(backupLink,Bytes(link,256*1024));Need(Hash(backupLink)==verified.OriginalHash,"旧快捷方式备份无法核对。");
          }else if(Attributes(link)!=null)link=Join(desktop,"Patrol 4 (已安装 "+version+").lnk");
          Need(action.Replace||Attributes(link)==null,"桌面快捷方式已被其他应用占用。");
          linkTemp=Join(desktop,"Patrol-setup-"+NewId()+".lnk");
          NewLink(linkTemp,Join(target,GameExe),next.Owner);
          if(action.Replace)Need(Hash(link)==opted.OriginalHash,"旧快捷方式发生变化，没有覆盖。");
          changedLinkHash=Hash(linkTemp);ReplaceFile(linkTemp,link,action.Replace);updatedLink=link;
          next.Link=link;next.LinkHash=changedLinkHash;next.OriginalShortcut=backupLink;
          var live=ReadLink(link);
          Need(live!=null&&live.OriginalHash==next.LinkHash&&Same(live.Target,Join(target,GameExe))&&live.Description=="Patrol 3 installer "+next.Owner,"无法验证新桌面快捷方式。");
        }
        recordTemp=Join(state,"install-"+NewId()+".tmp");
        NewFile(recordTemp,Utf8.GetBytes(json.Serialize(next)+"\n"));
        ReplaceFile(recordTemp,Record,old!=null);
      }catch(Exception cause){
        string caution="";
        try{
          if(updatedLink!=null&&Attributes(updatedLink)!=null&&Hash(updatedLink)==changedLinkHash){
            if(backupLink!=null){
              var restore=Join(desktop,"Patrol-restore-"+NewId()+".lnk");
              NewFile(restore,Bytes(backupLink,256*1024));ReplaceFile(restore,updatedLink,true);
            }else File.Delete(updatedLink);
          }
          if(movedNew&&Attributes(target)!=null){VerifyOwned(next,target);Directory.Move(target,stage);movedNew=false;}
          if(movedOld&&Attributes(target)==null){Directory.Move(previous,target);movedOld=false;}
        }catch{caution="\n自动回滚停在安全点。请保留原目录备份，不要覆盖："+previous;}
        if(!movedNew)ClearStage(stage,created);
        if(linkTemp!=null&&Attributes(linkTemp)!=null)try{Plain(linkTemp,false,true);File.Delete(linkTemp);}catch{}
        if(recordTemp!=null&&Attributes(recordTemp)!=null)try{Plain(recordTemp,false,true);File.Delete(recordTemp);}catch{}
        throw new InvalidOperationException(cause.Message+caution,cause);
      }
      string retained=null;
      if(movedOld&&old==null){try{Plain(previous,true,true);Directory.Delete(previous,false);}catch{retained=previous;}}
      if(movedOld&&old!=null){
        retained=previous;
        if(action.Clean){
          try {
            // New record published and shortcut remains valid before any owned old program file is removed.
            Need(Current().OwnershipHash==next.OwnershipHash,"新安装记录无法核实。");
            Need(next.Link!=null&&Same(Parent(next.Link),desktop)&&Hash(next.Link)==next.LinkHash,"桌面链接已更改，保留旧版备份。");
            var link=ReadLink(next.Link);
            Need(link!=null&&Same(link.Target,Join(target,GameExe))&&link.Description=="Patrol 3 installer "+next.Owner,"桌面链接不能核实，保留旧版备份。");
            Idle();
            var manifest=VerifyOwned(old,previous);DeleteListed(previous,manifest);retained=null;
          }catch{}
        }
      }
      return new Result{ok=true,installed=target,retained=retained,shortcut=next.Link,originalShortcut=next.OriginalShortcut};
    }
    private Choice Prompt(Installation old,LinkInfo legacy){
      using(var f=new Form {Text="Patrol 4 安装程序",ClientSize=new Size(690,370),StartPosition=FormStartPosition.CenterScreen,
             MaximizeBox=false,MinimizeBox=false,FormBorderStyle=FormBorderStyle.FixedDialog,Font=new Font("Microsoft YaHei UI",10)}){
        var title=new Label{Text="安装 Patrol 4  ·  "+version,Location=new Point(22,18),AutoSize=true,Font=new Font(f.Font.FontFamily,17,FontStyle.Bold)};
        var summary=new Label{Text=old!=null?"检测到上次受管安装。新版继续使用原位置。":
          "首装可选择 D 盘、E 盘等本机磁盘。请选择一个新文件夹，不要选已有解压目录。",Location=new Point(24,65),Size=new Size(630,45)};
        var entry=new TextBox{Location=new Point(25,111),Width=528,Text=old==null?defaultTarget:old.Path,ReadOnly=old!=null,AccessibleName="安装目录"};
        var browse=new Button{Text="浏览…",Location=new Point(565,108),Size=new Size(95,32),Enabled=old==null};
        browse.Click+=(s,e)=>{using(var b=new FolderBrowserDialog{Description="选择一个现有的上级目录，安装会放进其中的 Patrol 3 子文件夹。",ShowNewFolderButton=false}){
          if(b.ShowDialog(f)==DialogResult.OK)entry.Text=Join(b.SelectedPath,"Patrol 3");
        }};
        string message=old!=null?"旧版位置："+old.Path+"\n新版成功后，是否清理旧版程序文件？不会清理账号、设置或存档。":
          legacy!=null?"找到旧版桌面快捷方式："+legacy.Target+"\n这是手动下载的版本，旧程序不会自动删除。可选择替换快捷方式。":
          "不会删除手动下载的 EXE、ZIP 或旧目录。原有账号、设置和进度保留。";
        var hint=new Label{Location=new Point(25,155),Size=new Size(635,75),Text=message};
        var keep=new RadioButton{Location=new Point(25,234),Size=new Size(620,25),Text=old==null?"安装新版，保留旧程序和旧快捷方式":"安装新版，保留旧版程序的完整备份",Checked=true};
        var change=new RadioButton{Location=new Point(25,264),Size=new Size(625,26),Enabled=old!=null||legacy!=null,
          Text=old!=null?"安装新版并在确认成功后清理旧版程序":"安装新版并替换已核实的旧桌面快捷方式（保留旧程序）"};
        var install=new Button{Text="安装新版",Location=new Point(435,314),Size=new Size(110,35),DialogResult=DialogResult.OK};
        var cancel=new Button{Text="取消",Location=new Point(555,314),Size=new Size(105,35),DialogResult=DialogResult.Cancel};
        f.Controls.AddRange(new Control[]{title,summary,entry,browse,hint,keep,change,install,cancel});f.CancelButton=cancel;
        return f.ShowDialog()==DialogResult.OK?new Choice{Target=entry.Text.Trim(),Clean=old!=null&&change.Checked,Replace=old==null&&change.Checked}:new Choice{Cancel=true};
      }
    }
    private Result InstallWithStatus(Choice choice,LinkInfo legacy){
      Result result=null;Exception error=null;
      using(var f=new Form{Text="正在安装 Patrol 4",ClientSize=new Size(495,130),StartPosition=FormStartPosition.CenterScreen,
            FormBorderStyle=FormBorderStyle.FixedDialog,ControlBox=false,Font=new Font("Microsoft YaHei UI",10)}){
        f.Controls.Add(new Label{Text="正在校验和复制文件，请等安装完成。",Location=new Point(23,21),Size=new Size(450,30)});
        f.Controls.Add(new ProgressBar{Style=ProgressBarStyle.Marquee,MarqueeAnimationSpeed=23,Location=new Point(24,68),Size=new Size(445,22)});
        f.Shown+=(s,e)=>{
          var worker=new Thread(()=>{
            try{result=Install(choice,legacy);}catch(Exception x){error=x;}
            finally{f.BeginInvoke((MethodInvoker)(()=>f.Close()));}
          });
          worker.SetApartmentState(ApartmentState.STA);worker.Start();
        };
        f.ShowDialog();
      }
      if(error!=null)throw error;
      return result;
    }
    [STAThread] private static int Main(string[] args){
#if PATROL_TEST
      var result=new Result();
      try{
        Need(args.Length>=1&&args[0]=="install","Expected test install.");
        string root=Environment.GetEnvironmentVariable("PATROL_SETUP_FIXTURE");
        Need(!String.IsNullOrEmpty(root),"Fixture directory is required.");
        var test=new Setup(root);
        result=test.Install(new Choice{Target=args.Length>1?args[1]:"",Replace=args.Contains("replace"),Clean=args.Contains("clean"),Cancel=args.Contains("cancel")},test.FindLegacy(),args.Contains("fail-after-swap"));
      }catch(Exception e){result=new Result{ok=false,error=e.Message};}
      Console.OutputEncoding=new UTF8Encoding(false);
      Console.WriteLine(new JavaScriptSerializer().Serialize(result));return 0;
#else
      Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
      try{
        var engine=new Setup(null);
        var prior=engine.Current();var oldLink=prior==null?engine.FindLegacy():null;
        var choice=engine.Prompt(prior,oldLink);
        if(choice.Cancel)return 1602;
        var result=engine.InstallWithStatus(choice,oldLink);
        string end="Patrol 4 已安装到：\n"+result.installed+
          (result.shortcut==null?"":"\n桌面快捷方式："+result.shortcut)+
          (result.retained==null?"":"\n旧版程序已保留在：\n"+result.retained)+
          (result.originalShortcut==null?"":"\n旧桌面快捷方式已备份。")+
          "\n\n手动下载的旧程序、ZIP、账号和存档未改动。确认用原账号登录正常后，再决定是否手动清理旧的便携程序。";
        MessageBox.Show(end,"安装完成",MessageBoxButtons.OK,MessageBoxIcon.Information);return 0;
      }catch(Exception e){MessageBox.Show(e.Message,"安装未完成",MessageBoxButtons.OK,MessageBoxIcon.Error);return 1;}
#endif
    }
  }
}
