"""Authored strict mixed RTS input from exact PUBLIC c69d7d7 writer.
Usage: python3 emit-yrrp-mixed-ground.py /path/to/verified/spawner > mixed.json
No native game executable, live recording or game files.
The directory may contain the exact pin's original Git blobs fetched independently.
"""
import hashlib, json, pathlib, subprocess, sys, tempfile

root=pathlib.Path(sys.argv[1])
pins={
"ReplayFrameCodec.cpp":"b9ef68b08ee6058e39e0c61bc88970c986da8bc8",
"ReplayFrameCodec.h":"de0d6f188cf016bc56ba8bce319b559c8771eaff",
"ReplayFormat.h":"6223fa3434c81ce405a2eb5c864fe51fcc135db4",
}
def source(name):
    b=(root/"src/Replay"/name).read_bytes()
    assert hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()==pins[name]
    return b.decode().replace("\r\n","\n")
def between(text,start,stop):
    return text[text.index(start):text.index(stop,text.index(start))]
# Reuse the established public-writer extraction's exact read-independent shim.
# Only the original write path and little-endian EventClass envelope are compiled.
existing=pathlib.Path(__file__).with_name("emit-yrrp-golden.py").read_text()
shim=between(existing,'    shim = r"""','"""\n    # Author-selected typed actions.')[len('    shim = r"""'):]
codec=source("ReplayFrameCodec.cpp")
write=between(codec,"\tvoid FrameWriter::Reset()","\tbool FrameReader::ReadFrame(")
append=between(codec,"\t\ttemplate <typename T>","\t\tvoid AppendString(")
driver=r"""
}
#include <string>
EventClass ev(int type,int who,int frame,std::initializer_list<int> bytes) {
 EventClass e{}; e.type=type;e.house=who;e.Frame=frame;
 unsigned i=0;for(auto b:bytes)e.body[i++]=b; return e;
}
EventClass produce(int frame) {return ev(14,3,frame,{7,0,0,0,42,0,0,0,0,0,0,0});}
EventClass place(int who,int frame,int x,int y) {return ev(11,who,frame,{7,0,0,0,42,0,0,0,0,0,0,0,x,0,y,0});}
EventClass move(int who,int frame,int x,int y,int planning=0) {
 // YRpp 5118a57 generic object handle=66051, standard MEGAMISSION,
 // Mission::Move=2, empty Target/Follow, destination cell X+1000Y (RTTI11).
 int cell=x+1000*y;
 return ev(4,who,frame,{3,2,1,0,52,2,0,0,0,0,0,0,cell&255,(cell>>8)&255,(cell>>16)&255,(cell>>24)&255,11,0,0,0,0,0,planning});
}
int main(int argc,char** argv) {
 using namespace Replay;
 if(argc!=2)return 2;
 const std::string mode=argv[1];
 File file;FrameWriter writer;writer.Reset();RecordedFrameCapture frame{};
 frame.HasGameCRC=true;frame.GameCRC=0x1234; // placeholder observation, not native state
 auto emit=[&](std::vector<EventClass> e){
   if(!writer.WriteFrame(file,frame,e.size(),{})||!writer.WriteEvents(file,e))std::abort();
 };
 for(int f=0;f<180;f++){
   frame.FrameNumber=f;frame.SelectionTriggerObjectIDs.clear();
   if(mode=="trigger"&&f==80)frame.SelectionTriggerObjectIDs={513};
   if(f==10){
     if(mode=="same-frame")emit({produce(f),move(3,f,23,22)});
     else emit({produce(f)});
   }else if(f==30){
     auto m=move(3,f+(mode=="delta"?1:0),23,22,mode=="planning"?1:0);
     if(mode=="follow"){m.body[17]=1;m.body[21]=52;}
     if(mode=="formation") m=ev(5,3,f,{3,2,1,0,52,2,0,0,0,0,0,0x07,0x56,0,0,11,6,0,0,0,6,0,0,0});
     if(mode!="same-frame")emit({m});else emit({});
   }else if(mode=="placement-controls"&&f==11)emit({place(3,f,19,22)});
   else if(mode=="foreign-owner"&&f==70)emit({move(2,f,25,25)});
   else if(mode=="placement-controls"&&f==80)emit({place(2,f,19,22)});
   else if(mode=="placement-controls"&&f==90)emit({place(3,f,20,22)});
   else if(mode=="stop"&&f==80)emit({ev(4,3,f,{3,2,1,0,52,13,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0})});
   else if(f==120)emit({place(3,f,19,22)});
   else if(f==140)emit({move(3,f,22,22)});
   else emit({});
 }
 return !writer.WriteEndMarker(file);
}
"""
modes=["ordinary","placement-controls","foreign-owner","same-frame","delta","planning","follow","formation","stop","trigger"]
with tempfile.TemporaryDirectory() as td:
 p=pathlib.Path(td)
 for name in ("ReplayFormat.h","ReplayFrameCodec.h"):(p/name).write_text(source(name))
 (p/"GeneralStructures.h").write_text("struct Point2D { int X,Y; }; struct CoordStruct { int X,Y,Z; };")
 (p/"fixture.cpp").write_text(shim+append+write+driver)
 subprocess.run(["c++","-std=c++17","-fshort-wchar","-I",td,str(p/"fixture.cpp"),"-o",str(p/"emit")],check=True)
 print(json.dumps({mode:subprocess.check_output([str(p/"emit"),mode]).hex() for mode in modes},sort_keys=True))
