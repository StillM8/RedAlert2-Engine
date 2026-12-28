"""Recreate the literal frame fixture with the public spawner's own C++ writer.
Usage: python3 emit-yrrp-golden.py /path/to/clean/pinned/yrpp-spawner
No game binary, recording, assets, network, or installation is used.
"""
import pathlib, subprocess, sys, tempfile

if len(sys.argv) not in (2,3) or (len(sys.argv) == 3 and sys.argv[2] not in ("--target-orders", "--deploy-orders", "--house-samples", "--move-orders", "--attack-orders", "--move-stop-orders", "--production-place-orders", "--production-place-controls", "--production-place-selection-trigger")):
    raise SystemExit("Usage: emit-yrrp-golden.py /path/to/spawner [--target-orders | --deploy-orders | --house-samples | --move-orders | --attack-orders | --move-stop-orders | --production-place-orders | --production-place-controls | --production-place-selection-trigger]")

pin = "c69d7d723e4a36759a216e1c59c7bc1c0e475b19"
root = pathlib.Path(sys.argv[1]).resolve()
def source(path):
    # The committed blob, not a potentially edited working-tree copy.
    return subprocess.check_output(["git", "-C", str(root), "show", f"{pin}:{path}"]).decode().replace("\r\n", "\n")
def between(text, start, stop):
    return text[text.index(start):text.index(stop, text.index(start))]

with tempfile.TemporaryDirectory() as td:
    p = pathlib.Path(td)
    for name in ["ReplayFormat.h", "ReplayFrameCodec.h"]:
        (p/name).write_text(source("src/Replay/" + name))
    (p/"GeneralStructures.h").write_text("struct Point2D { int X,Y; }; struct CoordStruct { int X,Y,Z; };")
    codec = source("src/Replay/ReplayFrameCodec.cpp")
    # Only the original write path; no Win32 game, private headers or runtime hooks.
    write = between(codec, "\tvoid FrameWriter::Reset()", "\tbool FrameReader::ReadFrame(")
    append = between(codec, "\t\ttemplate <typename T>", "\t\tvoid AppendString(")
    # This fixture contains no text, so the unused Win32 text conversion is an assertion.
    shim = r"""
#include "ReplayFrameCodec.h"
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <initializer_list>
#pragma pack(push,1)
class EventClass { public: unsigned char type, used, house; unsigned int Frame; unsigned char body[104]; };
#pragma pack(pop)
static_assert(sizeof(EventClass)==111 && offsetof(EventClass,Frame)==3);
struct Debug { static void Log(const char*, ...) { std::abort(); } };
namespace Replay {
struct File { bool Write(const void* b, size_t n) {return std::fwrite(b,1,n,stdout)==n;} };
constexpr unsigned char FrameInfoType=28;
constexpr int FrameInfoCRCOffset=7,FrameInfoCommandCountOffset=11,FrameInfoDelayOffset=13;
int GetEventPayloadLength(unsigned char t) {
    return t<VanillaEventTypeCount? VanillaEventLength[t] : t==0x30? 2 : t==0x31? 16 : -1;
}
void AppendString(std::vector<uint8_t>&,const wchar_t*,size_t) { std::abort(); }
"""
    # Author-selected typed actions. Multi-byte fields are little endian. No real user/chat data.
    driver = r"""
}
EventClass ev(int t,int who,int frame,std::initializer_list<int> body) {
    EventClass e{}; e.type=t;e.house=who;e.Frame=frame;
    unsigned i=0;for(auto b:body)e.body[i++]=b;return e;
}
int main() {
    using namespace Replay;
    File file;FrameWriter writer;writer.Reset();RecordedFrameCapture frame{};
    frame.FrameNumber=0;frame.SelectedObjectIDs={513};
    frame.HasGameCRC=true;frame.GameCRC=0x1234;
    auto emit=[&](std::vector<EventClass> events){
        if(!writer.WriteFrame(file,frame,events.size(),{}) || !writer.WriteEvents(file,events)) std::abort();
    };
    emit({ev(14,1,3,{7,0,0,0,42,0,0,0,1,0,0,0}),
          ev(28,255,0,{2,0,0,0,8,0,3}),ev(0x60,2,0,{0x55,0xaa})});
    frame.FrameNumber=130;frame.HasGameCRC=false;frame.SelectedObjectIDs.clear();
    emit({ev(9,2,129,{0x34,0x12,0,0,1}),ev(3,2,130,{5,0,0,0}),
          ev(11,1,132,{7,0,0,0,42,0,0,0,0,0,0,0,0xfd,0xff,18,0}),
          ev(0x30,3,130,{9,1}),ev(0x31,2,130,{})});
    frame.FrameNumber=144;frame.SelectionTriggerObjectIDs={100,201};
    emit({ev(4,0,145,{99,0,0,0,1,2,0,0,0,0,0,0,0x54,0x30,0,0,11,0,0,0,0,0,1})});
    return !writer.WriteEndMarker(file);
}
"""
    if len(sys.argv)==3:
        a=driver.index("    emit({ev(14")
        b=driver.index("    return !writer.WriteEndMarker(file);",a)
        target_driver=r"""
    frame.SelectedObjectIDs.clear();
    frame.FrameNumber=10;
    emit({ev(21,3,10,{3,2,1,0,52})});
    frame.FrameNumber=15;
    emit({ev(22,3,15,{3,2,1,0,52})});
"""
        deploy_driver=r"""
    frame.SelectedObjectIDs.clear();
    frame.FrameNumber=4;
    emit({ev(9,3,4,{3,2,1,0,52})});
    frame.FrameNumber=8;
    emit({ev(9,2,8,{3,2,1,0,52})});
    frame.FrameNumber=12;
    emit({ev(9,3,12,{3,2,1,0,52})});
"""
        move_driver=r"""
    // Standard MEGAMISSION, ordinary Mission::Move, generic unit handle
    // 66051, empty target/follow, explicit Cell destination (X+1000*Y).
    frame.SelectedObjectIDs.clear();
    frame.FrameNumber=4;
    emit({ev(4,0,6,{3,2,1,0,52,2,0,0,0,0,0,0,0x1d,0x52,0,0,11,0,0,0,0,0,0})});
    frame.FrameNumber=44;
    // Independently authored wrong-owner command at a different destination.
    emit({ev(4,1,47,{3,2,1,0,52,2,0,0,0,0,0,0,0xef,0x59,0,0,11,0,0,0,0,0,0})});
    frame.FrameNumber=100;
    emit({ev(4,0,105,{3,2,1,0,52,2,0,0,0,0,0,0,0x36,0x4e,0,0,11,0,0,0,0,0,0})});
    frame.FrameNumber=175;
    emit({});
"""
        attack_driver=r"""
    // Standard MEGAMISSION, ordinary Mission::Attack, generic unit handle
    // 66051 and explicit generic target handles 131844 / 131845. No planned
    // routes, destination cell or follow reference.
    frame.SelectedObjectIDs.clear();
    frame.FrameNumber=4;
    // Wrong-owner selection of the same attacker.
    emit({ev(4,1,6,{3,2,1,0,52,1,0,4,3,2,0,52,0,0,0,0,0,0,0,0,0,0,0})});
    frame.FrameNumber=44;
    emit({ev(4,0,47,{3,2,1,0,52,1,0,4,3,2,0,52,0,0,0,0,0,0,0,0,0,0,0})});
    frame.FrameNumber=100;
    emit({ev(4,0,105,{3,2,1,0,52,1,0,5,3,2,0,52,0,0,0,0,0,0,0,0,0,0,0})});
    frame.FrameNumber=175;
    emit({});
"""
        stop_driver=r"""
    // Ordinary Move and Stop, same independently identified generic object
    // handle. Stop has no target, destination, follow or planning flag.
    frame.SelectedObjectIDs.clear();
    frame.FrameNumber=4;
    emit({ev(4,0,6,{3,2,1,0,52,2,0,0,0,0,0,0,0xc5,0x61,0,0,11,0,0,0,0,0,0})});
    frame.FrameNumber=8;
    // Non-owner Stop must not interrupt the other house's moving unit.
    emit({ev(4,1,9,{3,2,1,0,52,13,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0})});
    frame.FrameNumber=17;
    emit({ev(4,0,18,{3,2,1,0,52,13,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0})});
    frame.FrameNumber=100;
    emit({ev(4,0,105,{3,2,1,0,52,2,0,0,0,0,0,0,0x36,0x4e,0,0,11,0,0,0,0,0,0})});
    frame.FrameNumber=108;
    emit({ev(4,1,109,{3,2,1,0,52,13,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0})});
    frame.FrameNumber=175;
    emit({});
"""
        stats_driver=r"""
    frame.SelectedObjectIDs.clear();
    HouseStatsSample one{}, two{};
    one.HouseIndex=3; one.Credits=10000; one.Buildings=1; one.BuildingValue=400; one.Flags=144;
    two.HouseIndex=2; two.Credits=8000; two.Units=1; two.ArmyValue=600; two.Flags=16;
    frame.HasHouseStats=true; frame.HouseStats={one,two};
    emit({});
    frame.HasHouseStats=false; frame.HouseStats.clear();
    frame.FrameNumber=15;
    emit({ev(22,3,15,{3,2,1,0,52})});
    frame.FrameNumber=60;
    one.Credits=10200; one.Buildings=0; one.BuildingValue=0;
    frame.HasHouseStats=true; frame.HouseStats={one,two};
    emit({});
"""
        production_driver=r"""
    // Scope: one land BuildingType(7), heap42, IsNaval=0, exact zero delta.
    // The true captured native game never ran these fabricated inputs.
    frame.SelectedObjectIDs.clear();
    for (int f=0;f<180;++f) {
        frame.FrameNumber=f;
        if (f==10) emit({ev(14,3,f,{7,0,0,0,42,0,0,0,0,0,0,0})});
        else if (f==120) emit({ev(11,3,f,{7,0,0,0,42,0,0,0,0,0,0,0,19,0,22,0})});
        else emit({});
    }
"""
        production_control_driver=production_driver.replace(
            "else if (f==120)",
            """else if (f==11) emit({ev(11,3,f,{7,0,0,0,42,0,0,0,0,0,0,0,19,0,22,0})});
        else if (f==80) emit({ev(11,2,f,{7,0,0,0,42,0,0,0,0,0,0,0,19,0,22,0})});
        else if (f==90) emit({ev(11,3,f,{7,0,0,0,42,0,0,0,0,0,0,0,20,0,22,0})});
        else if (f==120)""")
        # Native tag5 records a genuine gameplay selection-trigger spring, not view-only selection.
        production_trigger_driver=production_driver.replace(
            "frame.FrameNumber=f;",
            "frame.FrameNumber=f; frame.SelectionTriggerObjectIDs.clear(); if(f==80) frame.SelectionTriggerObjectIDs={513};")
        driver=driver[:a]+{"--target-orders":target_driver,"--deploy-orders":deploy_driver,"--house-samples":stats_driver,"--move-orders":move_driver,"--attack-orders":attack_driver,"--move-stop-orders":stop_driver,"--production-place-orders":production_driver,"--production-place-controls":production_control_driver,"--production-place-selection-trigger":production_trigger_driver}[sys.argv[2]]+driver[b:]
    (p/"fixture.cpp").write_text(shim+append+write+driver)
    subprocess.run(["c++","-std=c++17","-fshort-wchar","-I",td,str(p/"fixture.cpp"),"-o",str(p/"emit")],check=True)
    print(subprocess.check_output([str(p/"emit")]).hex())
