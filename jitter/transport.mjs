import {musicMs,rate} from './model.mjs';

// AudioBufferSourceNode is one-shot. Recreate it for each A/B switch and retain
// the musical position after the different startup waits.
export class Audition {
  constructor(update){
    this.update=update;this.track='a';this.offset=0;this.token=0;this.node=null;this.frame=0;
  }
  load(experiment){
    this.stop();this.data=experiment;this.buffers={};this.track='a';this.emit();
  }
  position(){
    return this.node?Math.min(this.offset+(this.ctx.currentTime-this.started),this.buffer().duration):this.offset;
  }
  buffer(){
    if(!this.buffers[this.track]){
      const pcm=this.track==='a'?this.data.pcmA:this.data.pcmB;
      const buffer=this.ctx.createBuffer(1,pcm.length,rate),dest=buffer.getChannelData(0);
      for(let i=0;i<pcm.length;i++)dest[i]=pcm[i]/32768;
      this.buffers[this.track]=buffer;
    }
    return this.buffers[this.track];
  }
  emit(){
    if(!this.data)return;
    let peak=0;
    if(this.node){
      this.analyser.getFloatTimeDomainData(this.samples);
      for(const v of this.samples)peak=Math.max(peak,Math.abs(v));
    }
    const elapsed=this.position()*1000,delay=this.data.conf[this.track];
    this.update({track:this.track,playing:Boolean(this.node),waiting:Boolean(this.node)&&elapsed<delay,
      musicalMs:Math.min(musicMs,Math.max(0,elapsed-delay)),peak});
  }
  detach(){
    cancelAnimationFrame(this.frame);this.frame=0;
    if(this.node){this.node.onended=null;this.node.stop();this.node.disconnect();this.node=null;}
  }
  pause(){
    this.token++;this.offset=this.position();this.detach();this.emit();
  }
  stop(){
    this.token++;this.detach();this.offset=0;this.emit();
  }
  async play(track){
    const token=++this.token;
    if(!this.ctx){
      const Context=window.AudioContext||window.webkitAudioContext;
      if(!Context)throw Error('Web Audio unavailable');
      this.ctx=new Context();this.analyser=this.ctx.createAnalyser();this.analyser.fftSize=256;
      this.samples=new Float32Array(this.analyser.fftSize);this.analyser.connect(this.ctx.destination);
    }
    await this.ctx.resume();if(token!==this.token)return;
    if(this.ctx.state!=='running')throw Error('Audio output is suspended');
    const wasPlaying=Boolean(this.node),oldTrack=this.track,wasAt=this.position();
    this.detach();this.track=track;
    if(wasPlaying&&oldTrack!==track)this.offset=Math.max(0,wasAt+(this.data.conf[track]-this.data.conf[oldTrack])/1000);
    else if(wasPlaying||oldTrack!==track)this.offset=0;
    const audio=this.buffer();if(this.offset>=audio.duration)this.offset=0;
    const node=this.ctx.createBufferSource();node.buffer=audio;node.connect(this.analyser);
    this.node=node;this.started=this.ctx.currentTime;
    node.onended=()=>{
      if(this.node!==node)return;
      this.node=null;node.disconnect();cancelAnimationFrame(this.frame);this.frame=0;this.offset=audio.duration;this.emit();
    };
    node.start(0,this.offset);
    const tick=()=>{this.emit();if(this.node===node)this.frame=requestAnimationFrame(tick);};tick();
  }
}

// Some engines expose HTML audio but no Web Audio. Trim equivalent same-origin
// PCM masters by their excess leading silence to get the exact selected buffer.
export class NativeAudition {
  constructor(update,getURL){this.update=update;this.getURL=getURL;this.track='a';this.offset=0;this.token=0;this.frame=0;this.audio=null;}
  position(){return this.audio?Math.max(0,this.audio.currentTime-this.trim):this.offset;}
  emit(){
    if(!this.data)return;
    const elapsed=this.position(),delay=this.data.conf[this.track];
    const pcm=this.track==='a'?this.data.pcmA:this.data.pcmB;
    let peak=0;
    if(this.audio&&!this.audio.paused){
      const at=Math.floor(elapsed*rate);
      for(let i=at;i<Math.min(pcm.length,at+256);i++)peak=Math.max(peak,Math.abs(pcm[i]/32768));
    }
    this.update({track:this.track,playing:Boolean(this.audio&&!this.audio.paused),waiting:Boolean(this.audio&&!this.audio.paused)&&elapsed*1000<delay,
      musicalMs:Math.max(0,Math.min(musicMs,elapsed*1000-delay)),peak});
  }
  detach(){
    cancelAnimationFrame(this.frame);this.frame=0;
    if(this.audio){this.audio.onended=null;this.audio.onloadedmetadata=null;this.audio.pause();this.audio.removeAttribute('src');this.audio.load();this.audio=null;}
  }
  load(data){this.stop();this.data=data;this.track='a';this.emit();}
  stop(){this.token++;this.detach();this.offset=0;this.emit();}
  pause(){this.token++;this.offset=this.position();this.detach();this.emit();}
  async play(track){
    const token=++this.token,oldTrack=this.track,wasPlaying=Boolean(this.audio&&!this.audio.paused),old=this.position();
    if(wasPlaying&&oldTrack!==track)this.offset=Math.max(0,old+(this.data.conf[track]-this.data.conf[oldTrack])/1000);
    else if(wasPlaying||oldTrack!==track)this.offset=0;
    this.detach();this.track=track;
    const el=new Audio(),duration=(musicMs+this.data.conf[track])/1000;
    if(this.offset>=duration)this.offset=0;
    const asset=this.getURL(track);this.trim=asset.skip;
    const offset=this.offset+this.trim;el.preload='auto';
    el.onloadedmetadata=()=>{if(offset>0&&this.audio===el)el.currentTime=offset;};
    this.audio=el;el.src=asset.url;
    let timer;
    try{
      await Promise.race([el.play(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Audio startup timed out')),4500);})]);
    }catch(error){
      if(token!==this.token)return;
      this.detach();this.offset=0;this.emit();throw error;
    }finally{clearTimeout(timer);}
    if(token!==this.token)return;
    el.onended=()=>{if(this.audio!==el)return;this.detach();this.offset=duration;this.emit();};
    const tick=()=>{this.emit();if(this.audio===el)this.frame=requestAnimationFrame(tick);};tick();
  }
}
