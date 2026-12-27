// Independently authored flat SHP frames, never game artwork.
export function authoredResultShp(width:number,height:number,indices:readonly number[]):Uint8Array {
    const n=indices.length,header=8+n*24,frameSize=width*height;
    const bytes=new Uint8Array(header+n*frameSize),view=new DataView(bytes.buffer);
    view.setUint16(2,width,true);view.setUint16(4,height,true);view.setUint16(6,n,true);
    for(let i=0;i<n;i++){
        const offset=8+24*i,start=header+i*frameSize;
        view.setUint16(offset+4,width,true);view.setUint16(offset+6,height,true);
        view.setUint32(offset+20,start,true);bytes.fill(indices[i],start,start+frameSize);
    }
    return bytes;
}
