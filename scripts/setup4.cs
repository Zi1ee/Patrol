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
using System.Security.Principal;
using Microsoft.Win32.SafeHandles;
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
    public ManagedRollback Previous, PendingPrune;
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
    public bool recycled, alreadyCurrent, olderRollbackRemoved;
    public string retentionError;
    public string error, installed, retained, shortcut, originalShortcut, cleanupError, recycledSource, recycleDestination;
  }
  public sealed class Choice {
    public string Target;
    public bool Replace, Cancel;
    internal string LegacyPath, PruneApproval;
    internal Setup.OldExecutable Confirmed;
#if PATROL_TEST
    internal bool FailRecycle;
#endif
  }
  internal sealed partial class Setup {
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
    private bool RelevantRunning(Process p){
      if(p.HasExited)return false;
#if PATROL_TEST
      // Isolated tests affect only fixture paths, never the user's currently running game or profile.
      // If the path cannot be verified, do not assume the process is outside the fixture.
      if(fixture!=null){
        try{
          var executable=p.MainModule.FileName;
          if(!String.IsNullOrWhiteSpace(executable)&&Path.IsPathRooted(executable)&&!Inside(executable,fixture))return false;
        }catch(System.ComponentModel.Win32Exception){return !p.HasExited;}
      }
#endif
      return true;
    }
    private void Idle(){
      foreach(var p in Process.GetProcessesByName("Patrol 3"))using(p){
        if(RelevantRunning(p))throw new InvalidOperationException("请先正常退出 Patrol 3，再运行安装程序。没有强行关闭游戏。");
      }
    }
    // Published ZIPs can share an identical Electron launcher. Require the full release tuple.
    private const string ExtractedExeHash="e486c4a95af3ba583833fb7563742db7af3a21c09d38e0ea47480e6d0f9dff57";
    private const string Preview5PortableHash="48bd7191590013ebb1019e6df6d54dcfb9b26e5f0487d3b184c0be6ac7d28a72";
    private const string Stable40PortableHash="d772efd50ed4f92256b9b8d761f4f4e3382ee2aa50698dbc822668c4bebeea3a";
    private static readonly string[][] OldArchiveHashes={
      new[]{"4.0.0","eca26a932ff904e4e454531cae7055d947fa7f1474a5399e14815b3fc41b6859","09a952701b5c4040a913a2a5fec811e18195aedb3370e16ae8fb11e62fef9337"},
      new[]{"3.0.0-preview.2","ac93abe360141b40799d42da9029fbb20daf0130432a31e8fca56ad6cfab16a0","05b7d3ea9e779c868225b8a9e90e3474c277e4680f4566cdd56bf81b6e68eae0"},
      new[]{"3.0.0-preview.3","1860992f683645a2dc1853bb3ff2891c50d60f0edd459755316b69cb7c6e92f2","f130e48ad8b9599cd882234c5e184596c11a5604e2eadc9ad4723e36f577f8e9"},
      new[]{"3.0.0-preview.4","7ede8f773d5125080e9e7852517bdac17e4f71b569f1e406301c5691644c214b","d8fa4869292b13361fa63673ce5b2465643f7a6d4ce0f2cb28555675c073e06f"},
      new[]{"3.0.0-preview.5","a81084a7d629784b6a0ddb5e705357e7a5a420d2d2438c283f60da04ff4cc1c8","9670633b8aba70988720937c204b1bbed4bf2dc4939bf9837ddf3843cb3c044f"}
    };
    [StructLayout(LayoutKind.Sequential)]
    internal struct FileIdentity {
      internal uint Attributes, CreationLow, CreationHigh, AccessLow, AccessHigh, WriteLow, WriteHigh;
      internal uint Volume, SizeHigh, SizeLow, Links, IdHigh, IdLow;
      internal bool SameObject(FileIdentity b){
        return Volume==b.Volume&&IdHigh==b.IdHigh&&IdLow==b.IdLow&&Links==b.Links&&
          SizeHigh==b.SizeHigh&&SizeLow==b.SizeLow&&CreationHigh==b.CreationHigh&&CreationLow==b.CreationLow&&
          WriteHigh==b.WriteHigh&&WriteLow==b.WriteLow;
      }
    }
    internal sealed class OldExecutable {
      internal string Path, Version, ExeHash, PackageHash, JarHash;
      internal FileIdentity Identity, PackageIdentity, JarIdentity;
      internal bool SameFile(OldExecutable b){
        return b!=null&&Version==b.Version&&ExeHash==b.ExeHash&&PackageHash==b.PackageHash&&JarHash==b.JarHash&&
          Identity.SameObject(b.Identity)&&PackageIdentity.SameObject(b.PackageIdentity)&&JarIdentity.SameObject(b.JarIdentity);
      }
    }
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
    private static extern SafeFileHandle CreateFileW(string name,uint access,uint share,IntPtr security,uint creation,uint flags,IntPtr template);
    [DllImport("kernel32.dll",SetLastError=true)]
    [return:MarshalAs(UnmanagedType.Bool)]
    private static extern bool GetFileInformationByHandle(SafeFileHandle file,out FileIdentity info);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
    private static extern uint GetFinalPathNameByHandleW(SafeFileHandle file,StringBuilder name,uint size,uint flags);
    private static void OriginalPath(SafeFileHandle handle,string path){
      var b=new StringBuilder(512);
      uint n=GetFinalPathNameByHandleW(handle,b,(uint)b.Capacity,0);
      Need(n>0&&n<b.Capacity&&Same(b.ToString(),@"\\?\"+path),"文件或目录不是原始规范路径（不支持链接或短路径）。");
    }
    private static FileIdentity Identify(SafeFileHandle handle,string path){
      OriginalPath(handle,path);
      FileIdentity f;
      Need(GetFileInformationByHandle(handle,out f)&&f.Links==1&&
        (f.Attributes&(uint)(FileAttributes.Directory|FileAttributes.ReparsePoint|FileAttributes.ReadOnly|FileAttributes.Offline))==0,
        "文件必须可写、在本机且只有一个硬链接。");
      return f;
    }
    private static void PinDirectories(string dir,List<SafeFileHandle> pins){
      // Do not allow ancestors to be renamed or redirected while Windows receives this operation.
      Chain(dir,true);
      var chain=new Stack<string>();
      for(string p=dir;p!=null&&p.Length>=3;p=Parent(p))chain.Push(p);
      foreach(string p in chain){
        var h=CreateFileW(p,0,3,IntPtr.Zero,3,0x02200000,IntPtr.Zero);
        pins.Add(h);
        FileIdentity f;
        Need(!h.IsInvalid&&GetFileInformationByHandle(h,out f)&&
             (f.Attributes&(uint)(FileAttributes.ReparsePoint|FileAttributes.Directory))==(uint)FileAttributes.Directory,
             "无法安全核实文件的上级目录。");
        OriginalPath(h,p);
      }
    }
    private void ChosenIdle(string path){
      Idle();
      foreach(var p in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(path)))using(p){
        if(RelevantRunning(p))throw new InvalidOperationException("所选旧版或同名程序仍在运行；先退出后重试。");
      }
    }
    private OldExecutable InspectExecutable(string value,string installTarget,bool probeWrite=true){
      string path=Canonical(value);
      Need(Same(path,value)&&Same(Path.GetExtension(path),".exe"),"仅可选择一个规范路径下的旧版 EXE。");
      if(fixture!=null)Need(Inside(path,fixture),"测试只能选择隔离目录里的文件。");
      var protectedRoots=new[]{state,Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
        Join(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Patrol 3"),
        Environment.GetFolderPath(Environment.SpecialFolder.Windows),Join(Path.GetPathRoot(path),"$RECYCLE.BIN")};
      Need(!protectedRoots.Any(root=>Inside(path,root))&&!Inside(path,installTarget)&&
           !Same(path,Assembly.GetExecutingAssembly().Location),"不能回收安装程序、新安装目录、系统位置或存档目录里的文件。");
      ChosenIdle(path);
      var pins=new List<SafeFileHandle>();
      try{
        PinDirectories(Parent(path),pins);Plain(path,false,true);
        Need(Attributes(Join(Parent(path),Marker))==null,"此文件位于受管程序目录。安装器会保持回退程序完整，不可单独回收。");
        FileIdentity probe=new FileIdentity();
        if(probeWrite)using(var check=File.Open(path,FileMode.Open,FileAccess.ReadWrite,FileShare.None))
          probe=Identify(check.SafeFileHandle,path);
        using(var exe=File.Open(path,FileMode.Open,FileAccess.Read,FileShare.Read)){
          var s=new OldExecutable{Path=path,Identity=Identify(exe.SafeFileHandle,path)};
          Need(!probeWrite||probe.SameObject(s.Identity),"所选文件在验证期间已改变。");
          Need(exe.Length==185120737||exe.Length==185166820||exe.Length==250777600,"无法验证为支持回收的官方旧版 Patrol EXE。");
          s.ExeHash=Hash(exe);
          if(exe.Length==185120737&&s.ExeHash==Preview5PortableHash)s.Version="3.0.0-preview.5";
          else if(exe.Length==185166820&&s.ExeHash==Stable40PortableHash)s.Version="4.0.0";
          else if(exe.Length==250777600&&s.ExeHash==ExtractedExeHash&&Same(Path.GetFileName(path),GameExe)){
            var package=Join(Parent(path),@"resources\app\package.json");
            var jar=Join(Parent(path),@"resources\server.jar");
            PinDirectories(Parent(package),pins);
            Plain(package,false,true);Plain(jar,false,true);
            using(var metadata=File.Open(package,FileMode.Open,FileAccess.Read,FileShare.Read))
            using(var server=File.Open(jar,FileMode.Open,FileAccess.Read,FileShare.Read)){
              Need(metadata.Length>0&&metadata.Length<=1024*1024&&server.Length>0&&server.Length<200L*1024*1024,"不支持该版本的程序文件。");
              s.PackageIdentity=Identify(metadata.SafeFileHandle,package);
              s.JarIdentity=Identify(server.SafeFileHandle,jar);
              s.PackageHash=Hash(metadata);s.JarHash=Hash(server);
            }
            var known=OldArchiveHashes.FirstOrDefault(x=>x[1]==s.PackageHash&&x[2]==s.JarHash);
            if(known!=null)s.Version=known[0];
          }
          Need(s.Version!=null&&Order(s.Version).CompareTo(Order(version))<0,"无法验证为更旧的官方 Patrol；当前版、新版和未知文件会保留。");
          Need(s.Identity.SameObject(Identify(exe.SafeFileHandle,path)),"所选文件在验证期间已改变。");
          return s;
        }
      }finally{foreach(var h in pins)h.Dispose();}
    }
    [ComImport,Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface ShellItem {
      [PreserveSig]int BindToHandler(IntPtr context,ref Guid handler,ref Guid iid,out TransferSource transfer);
      [PreserveSig]int GetParent(out ShellItem parent);
      [PreserveSig]int GetDisplayName(uint type,[MarshalAs(UnmanagedType.LPWStr)]out string name);
    }
    [ComImport,Guid("00adb003-bde9-45c6-8e29-d09f9353e108"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface TransferSource {
      // Unused vtable slots preceding RecycleItem (Windows SDK ShObjIdl_core.h).
      void Advise(); void Unadvise(); void SetProperties(); void OpenItem(); void MoveItem();
      [PreserveSig]int RecycleItem(ShellItem source,ShellItem recycleBin,uint flags,out ShellItem destination);
    }
    [DllImport("shell32.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]
    private static extern int SHCreateItemFromParsingName(string path,IntPtr context,ref Guid iid,out ShellItem item);
    private static void ReleaseCom(object o){if(o!=null)Marshal.FinalReleaseComObject(o);}
    private string RecycleExact(OldExecutable file,string installTarget){
      string path=file.Path,binPath;
      ChosenIdle(path);
      using(var identity=WindowsIdentity.GetCurrent())
        binPath=Join(Join(Path.GetPathRoot(path),"$RECYCLE.BIN"),identity.User.Value);
      var pins=new List<SafeFileHandle>();
      ShellItem source=null,folder=null,bin=null,destination=null;
      TransferSource transfer=null;
      try{
        PinDirectories(Parent(path),pins);
        if(file.PackageHash!=null)PinDirectories(Join(Parent(path),@"resources\app"),pins);
        Plain(path,false,true);
        // Retain a no-write handle until Shell finishes; sharing delete is required for the recycle move.
        using(var selected=File.Open(path,FileMode.Open,FileAccess.Read,FileShare.Read|FileShare.Delete))
        using(var metadata=file.PackageHash==null?null:File.Open(Join(Parent(path),@"resources\app\package.json"),FileMode.Open,FileAccess.Read,FileShare.Read))
        using(var jar=file.JarHash==null?null:File.Open(Join(Parent(path),@"resources\server.jar"),FileMode.Open,FileAccess.Read,FileShare.Read)){
          Need(!Inside(path,installTarget)&&file.Identity.SameObject(Identify(selected.SafeFileHandle,path))&&Hash(selected)==file.ExeHash,"旧版文件发生变化，未回收。");
          if(metadata!=null)Need(file.PackageIdentity.SameObject(Identify(metadata.SafeFileHandle,metadata.Name))&&
            file.JarIdentity.SameObject(Identify(jar.SafeFileHandle,jar.Name))&&Hash(metadata)==file.PackageHash&&Hash(jar)==file.JarHash,
            "旧版配套文件发生变化，未回收。");
          var iid=typeof(ShellItem).GUID;
          Marshal.ThrowExceptionForHR(SHCreateItemFromParsingName(path,IntPtr.Zero,ref iid,out source));
          Marshal.ThrowExceptionForHR(source.GetParent(out folder));
          Marshal.ThrowExceptionForHR(SHCreateItemFromParsingName("shell:::{645FF040-5081-101B-9F08-00AA002F954E}",IntPtr.Zero,ref iid,out bin));
          var bhid=new Guid("d5e346a1-f753-4932-b403-4574800e2498");
          var transferIid=typeof(TransferSource).GUID;
          Marshal.ThrowExceptionForHR(folder.BindToHandler(IntPtr.Zero,ref bhid,ref transferIid,out transfer));
          ChosenIdle(path);
          Need(file.Identity.SameObject(Identify(selected.SafeFileHandle,path)),"旧版文件在回收前发生变化。");
          using(var named=File.Open(path,FileMode.Open,FileAccess.Read,FileShare.Read|FileShare.Delete))
            Need(file.Identity.SameObject(Identify(named.SafeFileHandle,path)),"选中的路径已指向另一个文件。");
          // RecycleItem cannot permanently remove a file. No alternative delete operation is attempted.
          const uint TSF_DELETE_RECYCLE_IF_POSSIBLE=0x80;
          int status=transfer.RecycleItem(source,bin,TSF_DELETE_RECYCLE_IF_POSSIBLE,out destination);
          Need(status>=0&&destination!=null,"Windows 未能将该 EXE 移入回收站；不会永久删除。");
          string actual;
          const uint SIGDN_FILESYSPATH=0x80058000;
          Need(destination.GetDisplayName(SIGDN_FILESYSPATH,out actual)==0&&Same(Parent(actual),binPath)&&
               Path.GetFileName(actual).StartsWith("$R",StringComparison.OrdinalIgnoreCase)&&
               file.Identity.SameObject(Identify(selected.SafeFileHandle,actual))&&Attributes(path)==null,
               "无法核实 Windows 回收站结果；不会执行任何进一步清理。");
          return actual;
        }
      }finally{
        ReleaseCom(destination);ReleaseCom(transfer);ReleaseCom(bin);ReleaseCom(folder);ReleaseCom(source);
        foreach(var h in pins)h.Dispose();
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
      string previous=old==null?target+".previous-empty-"+NewId().Substring(0,8):PreviousSlot(target);
      string retiring=RetiringSlot(target);
      string priorRecord=old==null?null:Hash(Record);
      bool wasFolder=Attributes(target)!=null;
      Ownership installedManifest=null;
      if(old!=null){
        Need(Same(target,old.Path),"升级仅在原安装目录进行。此版本不迁移安装。");
        Need(Order(version).CompareTo(Order(old.Version))>=0,"不能降级安装。");
        installedManifest=VerifyOwned(old,target);
      }else if(wasFolder)Need(!Directory.EnumerateFileSystemEntries(target).Any(),"首装只能选择一个空的新目录。原目录内容没有被改动。");
      Idle();

      OldExecutable selected=null;
      string cleanupError=null;
      if(action.LegacyPath!=null){
        try{
          string requested=Canonical(action.LegacyPath);
          Need(!Inside(requested,PreviousSlot(target))&&!Inside(requested,retiring),
            "受管回退程序必须完整，不能从中选择单个 EXE 清理。");
          var candidate=InspectExecutable(requested,target);
          if(action.Confirmed!=null)Need(action.Confirmed.SameFile(candidate)&&Same(action.Confirmed.Path,candidate.Path),
            "所选 EXE 自确认后已改变，未回收。");
#if !PATROL_TEST
          Need(action.Confirmed!=null,"未明确确认旧 EXE，保留原文件。");
#endif
          selected=candidate;
        }catch(Exception e){cleanupError=e.Message;}
      }

      if(old!=null&&old.Version==version){
        Need(MatchingInstalledPayload(installedManifest),"同一版本的文件与安装包不一致。未改动旧程序。");
        var unchanged=ReportInstalled(old,old.Previous==null?null:old.Previous.Folder,selected,cleanupError,action);
        unchanged.alreadyCurrent=true;
        if(old.PendingPrune!=null&&Attributes(retiring)!=null)
          unchanged.retentionError="较早的回退清理尚未完成，未另外创建备份："+retiring;
        return unchanged;
      }

      if(old!=null){
        if(old.PendingPrune!=null)RollbackIdentity(old,old.PendingPrune,retiring);
        Need(Attributes(retiring)==null,"较早的受管回退还未清理，未开始安装，也未创建额外备份："+retiring);
        VerifyRecordedLink(old);
        if(old.Previous!=null){
          RollbackIdentity(old,old.Previous,previous);
          Need(action.PruneApproval==old.Previous.OwnershipHash,"需要明确同意替换这一份较早的受管回退。未改动原安装。");
          CheckedRollback(old,old.Previous,previous);
        }else Need(Attributes(previous)==null,"已有未登记的回退目录，不会覆盖或删除："+previous);
      }else Need(Attributes(PreviousSlot(target))==null&&Attributes(retiring)==null,"已发现此位置的旧回退目录，请选择一个新目录。");
      Need(new DriveInfo(System.IO.Path.GetPathRoot(target)).AvailableFreeSpace>650L*1024*1024,"所选磁盘至少需要约 650 MiB 空间用于安全暂存。");
      Chain(Canonical(state),false);Directory.CreateDirectory(state);Chain(Canonical(state),true);
      string stage=Join(Parent(target),"Patrol-stage-"+NewId());
      Need(Attributes(stage)==null,"无法创建独立的暂存目录。");
      var next=new Installation{Product=Product,Path=target,Version=version,Owner=old==null?NewId():old.Owner,

        Link=old==null?null:old.Link,LinkHash=old==null?null:old.LinkHash,OriginalShortcut=old==null?null:old.OriginalShortcut};
      string updatedLink=null, changedLinkHash=null, backupLink=null, linkTemp=null, recordTemp=null;
      bool movedOld=false,movedNew=false,movedRetiring=false;
      var created=new List<string>();
      try{
        Directory.CreateDirectory(stage);
        Extract(stage,created,next);
        Target(target,wasFolder);Idle();
        if(old!=null){
          Need(Hash(Record)==priorRecord,"安装记录自确认后改变，未移动旧程序。");
          var prior=VerifyOwned(old,target);
          Need(previous.Length+1+prior.Files.Max(x=>x.Name.Length)<248,"无法安全保留较长的旧安装路径。未移动旧版文件。");
          if(old.Previous!=null){
            var earlier=CheckedRollback(old,old.Previous,previous);
            Need(retiring.Length+1+earlier.Files.Max(x=>x.Name.Length)<248&&Attributes(retiring)==null,
              "较早回退的位置无法安全核实。未改动旧版。");
            Directory.Move(previous,retiring);movedRetiring=true;
            next.PendingPrune=Relocate(old.Previous,retiring);
          }
          next.Previous=Remember(old,previous);
        }else if(wasFolder)Need(!Directory.EnumerateFileSystemEntries(target).Any(),"所选目录已有新内容，未改动。");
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
        if(old!=null){VerifyRecordedLink(next);Need(Hash(Record)==priorRecord,"安装记录在切换过程中变化。");}
        else Need(Attributes(Record)==null,"安装状态在切换过程中变化。");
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
          if(movedRetiring&&Attributes(previous)==null){Directory.Move(retiring,previous);movedRetiring=false;}
        }catch{caution="\n自动回滚停在安全点。请保留原目录备份，不要覆盖："+previous;}
        if(!movedNew)ClearStage(stage,created);
        if(linkTemp!=null&&Attributes(linkTemp)!=null)try{Plain(linkTemp,false,true);File.Delete(linkTemp);}catch{}
        if(recordTemp!=null&&Attributes(recordTemp)!=null)try{Plain(recordTemp,false,true);File.Delete(recordTemp);}catch{}
        throw new InvalidOperationException(cause.Message+caution,cause);
      }

      string retained=movedOld?previous:null;
      if(movedOld&&old==null){try{Plain(previous,true,true);Directory.Delete(previous,false);retained=null;}catch{}}
      string retentionError=null;
      bool removed=false;
      if(movedRetiring){
        try{
          var published=Current();
          Need(Same(published.Path,next.Path)&&published.OwnershipHash==next.OwnershipHash&&
               published.PendingPrune!=null&&published.PendingPrune.OwnershipHash==next.PendingPrune.OwnershipHash,
               "新安装记录无法核实，保留较早回退。");
          VerifyOwned(next,target);VerifyRecordedLink(next);Idle();
          RemoveRetiredRollback(next);
          removed=true;
          FinalizeRollbackLedger(next);
        }catch(Exception error){
          retentionError="新版本已安装，最新的回退仍可用。较早的回退未能完整清理："+retiring+"\n"+error.Message;
        }
      }
      var result=ReportInstalled(next,retained,selected,cleanupError,action);
      result.olderRollbackRemoved=removed;
      result.retentionError=retentionError;
      return result;
    }

    private Result ReportInstalled(Installation next,string retained,OldExecutable selected,string cleanupError,Choice action){
      var result=new Result{ok=true,installed=next.Path,retained=retained,shortcut=next.Link,
        originalShortcut=next.OriginalShortcut,cleanupError=cleanupError};
      if(selected==null||cleanupError!=null)return result;
      try{
        var installed=Current();
        Need(installed!=null&&Same(installed.Path,next.Path)&&installed.Version==next.Version&&
          installed.Owner==next.Owner&&installed.OwnershipHash==next.OwnershipHash&&
          Same(installed.Link,next.Link)&&installed.LinkHash==next.LinkHash,"新安装记录无法核实，保留旧 EXE。");
        VerifyOwned(next,next.Path);VerifyRecordedLink(next);
        var current=InspectExecutable(selected.Path,next.Path);
        Need(selected.SameFile(current),"旧 EXE 已换成不同的文件，未回收。");
#if PATROL_TEST
        if(action.FailRecycle)throw new IOException("Injected Recycle Bin failure; old EXE preserved.");
#endif
        result.recycleDestination=RecycleExact(current,next.Path);
        result.recycled=true;
        result.recycledSource=current.Path;
        if(fixture==null)result.recycleDestination=null;
      }catch(Exception reason){result.cleanupError=reason.Message;}
      return result;
    }

    private static bool ConfirmRecycle(IWin32Window owner,OldExecutable candidate){
      using(var f=new Form{Text="确认回收旧版 EXE",ClientSize=new Size(670,222),StartPosition=FormStartPosition.CenterParent,
        MaximizeBox=false,MinimizeBox=false,FormBorderStyle=FormBorderStyle.FixedDialog,Font=new Font("Microsoft YaHei UI",10)}){
        var detail=new Label{Location=new Point(20,15),Size=new Size(630,54),
          Text="已核实官方旧版 "+candidate.Version+"。仅在新版、快捷方式和安装记录都验证通过后回收以下文件。"};
        var entry=new TextBox{Location=new Point(20,72),Size=new Size(630,26),ReadOnly=true,Text=candidate.Path,AccessibleName="待确认的旧版 EXE 完整路径"};
        var note=new Label{Location=new Point(20,107),Size=new Size(630,47),
          Text="只会移入 Windows 回收站，不会永久删除。其他文件、目录及存档保留。"};
        var yes=new Button{Text="确认回收此 EXE",Location=new Point(350,168),Size=new Size(147,34),DialogResult=DialogResult.OK};
        var no=new Button{Text="取消选择",Location=new Point(510,168),Size=new Size(140,34),DialogResult=DialogResult.Cancel};
        f.Controls.AddRange(new Control[]{detail,entry,note,yes,no});f.CancelButton=no;f.AcceptButton=no;
        f.Shown+=(s,e)=>no.Focus();
        return f.ShowDialog(owner)==DialogResult.OK;
      }
    }
    private Choice Prompt(Installation old,LinkInfo legacy){
      using(var f=new Form {Text="Patrol 4 安装程序",ClientSize=new Size(690,544),StartPosition=FormStartPosition.CenterScreen,
             MaximizeBox=false,MinimizeBox=false,FormBorderStyle=FormBorderStyle.FixedDialog,Font=new Font("Microsoft YaHei UI",10)}){
        var title=new Label{Text="安装 Patrol 4  ·  "+version,Location=new Point(22,18),AutoSize=true,Font=new Font(f.Font.FontFamily,17,FontStyle.Bold)};
        var summary=new Label{Text=old!=null?"检测到上次受管安装。新版继续使用原位置。":
          "首装可选择 D 盘、E 盘等本机磁盘。请选择一个新文件夹，不要选已有解压目录。",Location=new Point(24,65),Size=new Size(630,45)};
        var entry=new TextBox{Location=new Point(25,111),Width=528,Text=old==null?defaultTarget:old.Path,ReadOnly=old!=null,AccessibleName="安装目录"};
        var browse=new Button{Text="浏览…",Location=new Point(565,108),Size=new Size(95,32),Enabled=old==null};
        browse.Click+=(s,e)=>{using(var b=new FolderBrowserDialog{Description="选择一个现有的上级目录，安装会放进其中的 Patrol 3 子文件夹。",ShowNewFolderButton=false}){
          if(b.ShowDialog(f)==DialogResult.OK)entry.Text=Join(b.SelectedPath,"Patrol 3");
        }};

        bool replacingRollback=old!=null&&old.Previous!=null&&Order(version).CompareTo(Order(old.Version))>0;
        string message=old!=null?"安装目录不变。同一版本不重复占用空间；升级保留一份完整回退。":
          legacy!=null?"发现旧桌面快捷方式，可独立选择替换（不等于回收旧程序）。":
          "会保留旧程序、原有账号、设置和进度。";
        var hint=new Label{Location=new Point(25,153),Size=new Size(635,32),Text=message};
        var replace=new CheckBox{Location=new Point(25,190),Size=new Size(625,26),Enabled=old==null&&legacy!=null,
          Text="替换已核实的旧桌面快捷方式（将保留原快捷方式的备份）"};
        var cleanup=new CheckBox{Location=new Point(25,225),Size=new Size(625,25),
          Text="安装成功后，将我指定的一个旧版 EXE 移入 Windows 回收站"};
        var selectedPath=new TextBox{Location=new Point(25,270),Width=515,ReadOnly=true,Enabled=false,AccessibleName="已确认的旧版 EXE 路径"};
        var pick=new Button{Text="选择旧版 EXE…",Location=new Point(550,265),Size=new Size(110,35),Enabled=false};
        var safety=new Label{Location=new Point(25,307),Size=new Size(635,75),
          Text="这一项只回收你手动选中的一个官方旧 EXE，其他文件和存档保留。手动下载的安装包不会自行删除。"};
        var prune=new CheckBox{Location=new Point(25,378),Size=new Size(630,27),Visible=replacingRollback,
          Text="同意更新成功后，从磁盘清理下面这一份更早的受管回退（不会放入回收站）"};
        var oldSlot=new TextBox{Location=new Point(25,415),Size=new Size(635,30),ReadOnly=true,Visible=replacingRollback,
          AccessibleName="需要明确同意才能清理的较早受管回退路径",
          Text=replacingRollback?old.Previous.Folder:""};
        var install=new Button{Text=old!=null&&old.Version==version?"核对安装":"安装新版",
          Location=new Point(435,480),Size=new Size(110,35),DialogResult=DialogResult.OK};
        var cancel=new Button{Text="取消",Location=new Point(555,480),Size=new Size(105,35),DialogResult=DialogResult.Cancel};
        OldExecutable confirmed=null;
        cleanup.CheckedChanged+=(s,e)=>{
          selectedPath.Enabled=pick.Enabled=cleanup.Checked;
          if(!cleanup.Checked){confirmed=null;selectedPath.Clear();}
          install.Enabled=!cleanup.Checked||confirmed!=null;
        };
        pick.Click+=(s,e)=>{
          using(var picker=new OpenFileDialog{Title="选择一个旧版 Patrol EXE",Filter="Windows 程序 (*.exe)|*.exe",Multiselect=false,
            CheckFileExists=true,CheckPathExists=true,ValidateNames=true,DereferenceLinks=false,RestoreDirectory=true}){
            if(legacy!=null){picker.InitialDirectory=Parent(legacy.Target);picker.FileName=Path.GetFileName(legacy.Target);}
            if(picker.ShowDialog(f)!=DialogResult.OK)return;
            try{
              string proposed=Target(entry.Text.Trim());
              string chosen=Canonical(picker.FileName);
              Need(!Inside(chosen,PreviousSlot(proposed))&&!Inside(chosen,RetiringSlot(proposed)),
                "受管回退程序保持完整，不能从中选择单个 EXE。");
              var candidate=InspectExecutable(chosen,proposed);
              if(!ConfirmRecycle(f,candidate))return;
              confirmed=candidate;selectedPath.Text=confirmed.Path;install.Enabled=true;
            }catch(Exception failure){
              MessageBox.Show(f,"旧 EXE 未选中。"+Environment.NewLine+failure.Message,
                "保留文件",MessageBoxButtons.OK,MessageBoxIcon.Warning);
            }
          }
        };
        install.Click+=(s,e)=>{
          if(!replacingRollback)return;
          if(!prune.Checked){
            f.DialogResult=DialogResult.None;
            MessageBox.Show(f,"本次没有更新，也未清理。要继续，需要明确同意替换较早的受管回退；否则直接取消即可。",
              "保留旧版",MessageBoxButtons.OK,MessageBoxIcon.Information);
            return;
          }
          var choice=MessageBox.Show(f,"新版与快捷方式经核对后，才会从磁盘清理以下更早的受管回退：\n\n"+
            old.Previous.Folder+"\n\n仅清理经安装清单核验的程序文件；上一个版本、手动下载和存档保留。此项不会放入回收站。",
            "确认替换较早的受管回退",MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2);
          if(choice!=DialogResult.Yes){f.DialogResult=DialogResult.None;prune.Checked=false;}
        };
        f.Controls.AddRange(new Control[]{title,summary,entry,browse,hint,replace,cleanup,selectedPath,pick,safety,prune,oldSlot,install,cancel});
        f.CancelButton=cancel;
        return f.ShowDialog()==DialogResult.OK?new Choice{Target=entry.Text.Trim(),Replace=replace.Checked,
          LegacyPath=cleanup.Checked&&confirmed!=null?confirmed.Path:null,Confirmed=confirmed,
          PruneApproval=replacingRollback&&prune.Checked?old.Previous.OwnershipHash:null}:new Choice{Cancel=true};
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
    private static int RunWizard(Setup engine){
      Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
      try{
        var prior=engine.Current();var oldLink=prior==null?engine.FindLegacy():null;
        var choice=engine.Prompt(prior,oldLink);
        if(choice.Cancel)return 1602;
        var result=engine.InstallWithStatus(choice,oldLink);
        string end=(result.alreadyCurrent?"此版本已经安装，不重复复制程序：\n":"Patrol 4 已安装到：\n")+result.installed+
          (result.shortcut==null?"":"\n桌面快捷方式："+result.shortcut)+
          (result.retained==null?"":"\n旧版目录备份：\n"+result.retained)+
          (result.originalShortcut==null?"":"\n旧桌面快捷方式已备份。")+
          (result.recycled?"\n仅以下旧 EXE 已放入 Windows 回收站：\n"+result.recycledSource:"")+
          (result.cleanupError==null?"":"\n未能确认回收旧 EXE："+result.cleanupError)+
          (result.olderRollbackRemoved?"\n已清理经核验的较早受管程序回退。":"")+
          (result.retentionError==null?"":"\n"+result.retentionError)+
          "\n\n手动下载的文件与账号、设置、存档都不会被安装器自动删除。";
        MessageBox.Show(end,"安装完成",MessageBoxButtons.OK,MessageBoxIcon.Information);return 0;
      }catch(Exception e){MessageBox.Show(e.Message,"安装未完成",MessageBoxButtons.OK,MessageBoxIcon.Error);return 1;}
    }
    [STAThread] private static int Main(string[] args){
#if PATROL_TEST
      var result=new Result();
      try{
        Need(args.Length>=1&&(args[0]=="install"||args[0]=="wizard"),"Expected test install or wizard.");
        string root=Environment.GetEnvironmentVariable("PATROL_SETUP_FIXTURE");
        Need(!String.IsNullOrEmpty(root),"Fixture directory is required.");
        var test=new Setup(root);
        if(args[0]=="wizard")return RunWizard(test);
        var requested=args.Where(a=>a.StartsWith("--legacy-exe=",StringComparison.Ordinal)).ToArray();
        Need(requested.Length<=1,"Select only one old executable.");
        bool cleanupCanceled=args.Contains("cleanup-cancel");
        var fixturePrior=test.Current();
        result=test.Install(new Choice{Target=args.Length>1?args[1]:"",Replace=args.Contains("replace"),
          LegacyPath=!cleanupCanceled&&requested.Length==1?requested[0].Substring("--legacy-exe=".Length):null,
          PruneApproval=args.Contains("prune-old-rollback")&&fixturePrior!=null&&fixturePrior.Previous!=null?fixturePrior.Previous.OwnershipHash:null,
          FailRecycle=args.Contains("fail-recycle"),
          Cancel=args.Contains("cancel")},test.FindLegacy(),args.Contains("fail-after-swap"));
      }catch(Exception e){result=new Result{ok=false,error=e.Message};}
      Console.OutputEncoding=new UTF8Encoding(false);
      Console.WriteLine(new JavaScriptSerializer().Serialize(result));return 0;
#else
      try{return RunWizard(new Setup(null));}
      catch(Exception e){MessageBox.Show(e.Message,"安装未完成",MessageBoxButtons.OK,MessageBoxIcon.Error);return 1;}
#endif
    }
  }
}
