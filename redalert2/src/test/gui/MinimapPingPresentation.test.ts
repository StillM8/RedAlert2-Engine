import {expect,test} from "bun:test";
import * as THREE from "three";
import {MinimapPing} from "@/gui/screen/game/component/MinimapPing";

test("radar ping authored speed changes actual rendered line material, including first timestamp zero",()=>{
    const hi=0xff00ff,low=0x840084,rules={eventMinRadius:2,eventSpeed:1,eventRotationSpeed:0,eventColorSpeed:1/60};
    const ping=new MinimapPing(rules,hi,low);
    const line=ping.get3DObject() as THREE.LineSegments<THREE.BufferGeometry,THREE.LineBasicMaterial>;
    try{
        const high=new THREE.Color(hi),lower=new THREE.Color(low);
        expect(line.material.color.getHex()).toBe(hi);
        ping.update(0);expect(line.material.color.getHex()).toBe(hi);
        ping.update(500);expect(line.material.color.getHex()).toBe(high.clone().lerp(lower,.5).getHex());
        expect(line.scale.x).toBe(1);
        ping.update(1000);expect(line.material.color.getHex()).toBe(low);
        ping.update(1500);expect(line.material.color.getHex()).toBe(high.clone().lerp(lower,.5).getHex());
        ping.update(2000);expect(line.material.color.getHex()).toBe(hi);
        expect(line.geometry.attributes.position.count).toBe(8);
    }finally{ping.destroy();}
});

test("zero authored color speed leaves actual line color static and ordinary shrinking unchanged",()=>{
    const ping=new MinimapPing({eventMinRadius:2,eventSpeed:1,eventRotationSpeed:0,eventColorSpeed:0},0x00ffff,0x008484);
    const line=ping.get3DObject() as THREE.LineSegments<THREE.BufferGeometry,THREE.LineBasicMaterial>;
    try{
        ping.update(100);ping.update(200);expect(line.material.color.getHex()).toBe(0x00ffff);
        expect(line.scale.x).toBe(12);expect(line.scale.y).toBe(12);
    }finally{ping.destroy();}
});
