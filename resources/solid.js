(function(){var e=1e3,t=1001,n=1002,r=1003,i=1004,a=1006,o=1008,s=1009,c=1012,l=1014,u=1015,d=1016,f=1017,p=1018,m=1020,h=1023,g=1026,_=1027,v=1028,y=1029,b=1030,x=1031,S=1033,C=2300,w=2301,T=2302,E=2303,D=2400,O=2401,k=2402,A=`srgb`,ee=`srgb-linear`,j=`linear`,M=`srgb`,N=7680,P=2e3;function te(e){for(let t=e.length-1;t>=0;--t)if(e[t]>=65535)return!0;return!1}function F(e){return ArrayBuffer.isView(e)&&!(e instanceof DataView)}function I(e){return document.createElementNS(`http://www.w3.org/1999/xhtml`,e)}function ne(){let e=I(`canvas`);return e.style.display=`block`,e}var re={};function ie(...e){let t=`THREE.`+e.shift();console.log(t,...e)}function L(e){let t=e[0];if(typeof t==`string`&&t.startsWith(`TSL:`)){let t=e[1];t&&t.isStackTrace?e[0]+=` `+t.getLocation():e[1]=`Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.`}return e}function R(...e){e=L(e);let t=`THREE.`+e.shift();{let n=e[0];n&&n.isStackTrace?console.warn(n.getError(t)):console.warn(t,...e)}}function z(...e){e=L(e);let t=`THREE.`+e.shift();{let n=e[0];n&&n.isStackTrace?console.error(n.getError(t)):console.error(t,...e)}}function B(...e){let t=e.join(` `);t in re||(re[t]=!0,R(...e))}function ae(e,t,n){return new Promise(function(r,i){function a(){switch(e.clientWaitSync(t,e.SYNC_FLUSH_COMMANDS_BIT,0)){case e.WAIT_FAILED:i();break;case e.TIMEOUT_EXPIRED:setTimeout(a,n);break;default:r()}}setTimeout(a,n)})}var oe={0:0,2:6,4:4,3:5,1:1,6:2,7:7,5:3},se=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let n=this._listeners;n[e]===void 0&&(n[e]=[]),n[e].indexOf(t)===-1&&n[e].push(t)}hasEventListener(e,t){let n=this._listeners;return n!==void 0&&n[e]!==void 0&&n[e].indexOf(t)!==-1}removeEventListener(e,t){let n=this._listeners;if(n===void 0)return;let r=n[e];if(r!==void 0){let e=r.indexOf(t);e!==-1&&r.splice(e,1)}}dispatchEvent(e){let t=this._listeners;if(t===void 0)return;let n=t[e.type];if(n!==void 0){e.target=this;let t=n.slice(0);for(let n=0,r=t.length;n<r;n++)t[n].call(this,e);e.target=null}}},ce=`00.01.02.03.04.05.06.07.08.09.0a.0b.0c.0d.0e.0f.10.11.12.13.14.15.16.17.18.19.1a.1b.1c.1d.1e.1f.20.21.22.23.24.25.26.27.28.29.2a.2b.2c.2d.2e.2f.30.31.32.33.34.35.36.37.38.39.3a.3b.3c.3d.3e.3f.40.41.42.43.44.45.46.47.48.49.4a.4b.4c.4d.4e.4f.50.51.52.53.54.55.56.57.58.59.5a.5b.5c.5d.5e.5f.60.61.62.63.64.65.66.67.68.69.6a.6b.6c.6d.6e.6f.70.71.72.73.74.75.76.77.78.79.7a.7b.7c.7d.7e.7f.80.81.82.83.84.85.86.87.88.89.8a.8b.8c.8d.8e.8f.90.91.92.93.94.95.96.97.98.99.9a.9b.9c.9d.9e.9f.a0.a1.a2.a3.a4.a5.a6.a7.a8.a9.aa.ab.ac.ad.ae.af.b0.b1.b2.b3.b4.b5.b6.b7.b8.b9.ba.bb.bc.bd.be.bf.c0.c1.c2.c3.c4.c5.c6.c7.c8.c9.ca.cb.cc.cd.ce.cf.d0.d1.d2.d3.d4.d5.d6.d7.d8.d9.da.db.dc.dd.de.df.e0.e1.e2.e3.e4.e5.e6.e7.e8.e9.ea.eb.ec.ed.ee.ef.f0.f1.f2.f3.f4.f5.f6.f7.f8.f9.fa.fb.fc.fd.fe.ff`.split(`.`),le=Math.PI/180,ue=180/Math.PI;function de(){let e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,n=Math.random()*4294967295|0,r=Math.random()*4294967295|0;return(ce[e&255]+ce[e>>8&255]+ce[e>>16&255]+ce[e>>24&255]+`-`+ce[t&255]+ce[t>>8&255]+`-`+ce[t>>16&15|64]+ce[t>>24&255]+`-`+ce[n&63|128]+ce[n>>8&255]+`-`+ce[n>>16&255]+ce[n>>24&255]+ce[r&255]+ce[r>>8&255]+ce[r>>16&255]+ce[r>>24&255]).toLowerCase()}function V(e,t,n){return Math.max(t,Math.min(n,e))}function fe(e,t){return(e%t+t)%t}function pe(e,t,n){return(1-n)*e+n*t}function me(e){return 2**Math.floor(Math.log2(e))}function he(e){switch(e.constructor){case Uint32Array:return 4294967295;case Uint16Array:return 65535;case Uint8Array:case Uint8ClampedArray:return 255;case Int32Array:return 2147483647;case Int16Array:return 32767;case Int8Array:return 127;default:return}}function ge(e,t){if(t.constructor===Float32Array||typeof Float16Array<`u`&&t.constructor===Float16Array)return e;let n=he(t);if(n===void 0)throw Error(`THREE.MathUtils: Invalid component type.`);return Math.max(e/n,-1)}function _e(e,t){if(t.constructor===Float32Array||typeof Float16Array<`u`&&t.constructor===Float16Array)return e;let n=he(t);if(n===void 0)throw Error(`THREE.MathUtils: Invalid component type.`);return Math.round(e*n)}var H=class{static{this.prototype.isVector2=!0}constructor(e=0,t=0){this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw Error(`THREE.Vector2: index is out of range: `+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw Error(`THREE.Vector2: index is out of range: `+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,n=this.y,r=e.elements;return this.x=r[0]*t+r[3]*n+r[6],this.y=r[1]*t+r[4]*n+r[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=V(this.x,e.x,t.x),this.y=V(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=V(this.x,e,t),this.y=V(this.y,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(V(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let n=this.dot(e)/t;return Math.acos(V(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,n=this.y-e.y;return t*t+n*n}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let n=Math.cos(t),r=Math.sin(t),i=this.x-e.x,a=this.y-e.y;return this.x=i*n-a*r+e.x,this.y=i*r+a*n+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},ve=class{constructor(e=0,t=0,n=0,r=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=n,this._w=r}static slerpFlat(e,t,n,r,i,a,o){let s=n[r+0],c=n[r+1],l=n[r+2],u=n[r+3],d=i[a+0],f=i[a+1],p=i[a+2],m=i[a+3];if(u!==m||s!==d||c!==f||l!==p){let e=s*d+c*f+l*p+u*m;e<0&&(d=-d,f=-f,p=-p,m=-m,e=-e);let t=1-o;if(e<.9995){let n=Math.acos(e),r=Math.sin(n);t=Math.sin(t*n)/r,o=Math.sin(o*n)/r,s=s*t+d*o,c=c*t+f*o,l=l*t+p*o,u=u*t+m*o}else{s=s*t+d*o,c=c*t+f*o,l=l*t+p*o,u=u*t+m*o;let e=1/Math.sqrt(s*s+c*c+l*l+u*u);s*=e,c*=e,l*=e,u*=e}}e[t]=s,e[t+1]=c,e[t+2]=l,e[t+3]=u}static multiplyQuaternionsFlat(e,t,n,r,i,a){let o=n[r],s=n[r+1],c=n[r+2],l=n[r+3],u=i[a],d=i[a+1],f=i[a+2],p=i[a+3];return e[t]=o*p+l*u+s*f-c*d,e[t+1]=s*p+l*d+c*u-o*f,e[t+2]=c*p+l*f+o*d-s*u,e[t+3]=l*p-o*u-s*d-c*f,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,n,r){return this._x=e,this._y=t,this._z=n,this._w=r,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let n=e._x,r=e._y,i=e._z,a=e._order,o=Math.cos,s=Math.sin,c=o(n/2),l=o(r/2),u=o(i/2),d=s(n/2),f=s(r/2),p=s(i/2);switch(a){case`XYZ`:this._x=d*l*u+c*f*p,this._y=c*f*u-d*l*p,this._z=c*l*p+d*f*u,this._w=c*l*u-d*f*p;break;case`YXZ`:this._x=d*l*u+c*f*p,this._y=c*f*u-d*l*p,this._z=c*l*p-d*f*u,this._w=c*l*u+d*f*p;break;case`ZXY`:this._x=d*l*u-c*f*p,this._y=c*f*u+d*l*p,this._z=c*l*p+d*f*u,this._w=c*l*u-d*f*p;break;case`ZYX`:this._x=d*l*u-c*f*p,this._y=c*f*u+d*l*p,this._z=c*l*p-d*f*u,this._w=c*l*u+d*f*p;break;case`YZX`:this._x=d*l*u+c*f*p,this._y=c*f*u+d*l*p,this._z=c*l*p-d*f*u,this._w=c*l*u-d*f*p;break;case`XZY`:this._x=d*l*u-c*f*p,this._y=c*f*u-d*l*p,this._z=c*l*p+d*f*u,this._w=c*l*u+d*f*p;break;default:R(`Quaternion: .setFromEuler() encountered an unknown order: `+a)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let n=t/2,r=Math.sin(n);return this._x=e.x*r,this._y=e.y*r,this._z=e.z*r,this._w=Math.cos(n),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,n=t[0],r=t[4],i=t[8],a=t[1],o=t[5],s=t[9],c=t[2],l=t[6],u=t[10],d=n+o+u;if(d>0){let e=.5/Math.sqrt(d+1);this._w=.25/e,this._x=(l-s)*e,this._y=(i-c)*e,this._z=(a-r)*e}else if(n>o&&n>u){let e=2*Math.sqrt(1+n-o-u);this._w=(l-s)/e,this._x=.25*e,this._y=(r+a)/e,this._z=(i+c)/e}else if(o>u){let e=2*Math.sqrt(1+o-n-u);this._w=(i-c)/e,this._x=(r+a)/e,this._y=.25*e,this._z=(s+l)/e}else{let e=2*Math.sqrt(1+u-n-o);this._w=(a-r)/e,this._x=(i+c)/e,this._y=(s+l)/e,this._z=.25*e}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let n=e.dot(t)+1;return n<1e-8?(n=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=n):(this._x=0,this._y=-e.z,this._z=e.y,this._w=n)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=n),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(V(this.dot(e),-1,1)))}rotateTowards(e,t){let n=this.angleTo(e);if(n===0)return this;let r=Math.min(1,t/n);return this.slerp(e,r),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x*=e,this._y*=e,this._z*=e,this._w*=e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let n=e._x,r=e._y,i=e._z,a=e._w,o=t._x,s=t._y,c=t._z,l=t._w;return this._x=n*l+a*o+r*c-i*s,this._y=r*l+a*s+i*o-n*c,this._z=i*l+a*c+n*s-r*o,this._w=a*l-n*o-r*s-i*c,this._onChangeCallback(),this}slerp(e,t){let n=e._x,r=e._y,i=e._z,a=e._w,o=this.dot(e);o<0&&(n=-n,r=-r,i=-i,a=-a,o=-o);let s=1-t;if(o<.9995){let e=Math.acos(o),c=Math.sin(e);s=Math.sin(s*e)/c,t=Math.sin(t*e)/c,this._x=this._x*s+n*t,this._y=this._y*s+r*t,this._z=this._z*s+i*t,this._w=this._w*s+a*t,this._onChangeCallback()}else this._x=this._x*s+n*t,this._y=this._y*s+r*t,this._z=this._z*s+i*t,this._w=this._w*s+a*t,this.normalize();return this}slerpQuaternions(e,t,n){return this.copy(e).slerp(t,n)}random(){let e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),n=Math.random(),r=Math.sqrt(1-n),i=Math.sqrt(n);return this.set(r*Math.sin(e),r*Math.cos(e),i*Math.sin(t),i*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},U=class{static{this.prototype.isVector3=!0}constructor(e=0,t=0,n=0){this.x=e,this.y=t,this.z=n}set(e,t,n){return n===void 0&&(n=this.z),this.x=e,this.y=t,this.z=n,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw Error(`THREE.Vector3: index is out of range: `+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw Error(`THREE.Vector3: index is out of range: `+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(be.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(be.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,n=this.y,r=this.z,i=e.elements;return this.x=i[0]*t+i[3]*n+i[6]*r,this.y=i[1]*t+i[4]*n+i[7]*r,this.z=i[2]*t+i[5]*n+i[8]*r,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,n=this.y,r=this.z,i=e.elements,a=1/(i[3]*t+i[7]*n+i[11]*r+i[15]);return this.x=(i[0]*t+i[4]*n+i[8]*r+i[12])*a,this.y=(i[1]*t+i[5]*n+i[9]*r+i[13])*a,this.z=(i[2]*t+i[6]*n+i[10]*r+i[14])*a,this}applyQuaternion(e){let t=this.x,n=this.y,r=this.z,i=e.x,a=e.y,o=e.z,s=e.w,c=2*(a*r-o*n),l=2*(o*t-i*r),u=2*(i*n-a*t);return this.x=t+s*c+a*u-o*l,this.y=n+s*l+o*c-i*u,this.z=r+s*u+i*l-a*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,n=this.y,r=this.z,i=e.elements;return this.x=i[0]*t+i[4]*n+i[8]*r,this.y=i[1]*t+i[5]*n+i[9]*r,this.z=i[2]*t+i[6]*n+i[10]*r,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=V(this.x,e.x,t.x),this.y=V(this.y,e.y,t.y),this.z=V(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=V(this.x,e,t),this.y=V(this.y,e,t),this.z=V(this.z,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(V(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let n=e.x,r=e.y,i=e.z,a=t.x,o=t.y,s=t.z;return this.x=r*s-i*o,this.y=i*a-n*s,this.z=n*o-r*a,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let n=e.dot(this)/t;return this.copy(e).multiplyScalar(n)}projectOnPlane(e){return ye.copy(this).projectOnVector(e),this.sub(ye)}reflect(e){return this.sub(ye.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let n=this.dot(e)/t;return Math.acos(V(n,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,n=this.y-e.y,r=this.z-e.z;return t*t+n*n+r*r}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,n){let r=Math.sin(t)*e;return this.x=r*Math.sin(n),this.y=Math.cos(t)*e,this.z=r*Math.cos(n),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,n){return this.x=e*Math.sin(t),this.y=n,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),n=this.setFromMatrixColumn(e,1).length(),r=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=n,this.z=r,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=Math.random()*Math.PI*2,t=Math.random()*2-1,n=Math.sqrt(1-t*t);return this.x=n*Math.cos(e),this.y=t,this.z=n*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},ye=new U,be=new ve,W=class{static{this.prototype.isMatrix3=!0}constructor(e,t,n,r,i,a,o,s,c){this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,n,r,i,a,o,s,c)}set(e,t,n,r,i,a,o,s,c){let l=this.elements;return l[0]=e,l[1]=r,l[2]=o,l[3]=t,l[4]=i,l[5]=s,l[6]=n,l[7]=a,l[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],this}extractBasis(e,t,n){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),n.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let n=e.elements,r=t.elements,i=this.elements,a=n[0],o=n[3],s=n[6],c=n[1],l=n[4],u=n[7],d=n[2],f=n[5],p=n[8],m=r[0],h=r[3],g=r[6],_=r[1],v=r[4],y=r[7],b=r[2],x=r[5],S=r[8];return i[0]=a*m+o*_+s*b,i[3]=a*h+o*v+s*x,i[6]=a*g+o*y+s*S,i[1]=c*m+l*_+u*b,i[4]=c*h+l*v+u*x,i[7]=c*g+l*y+u*S,i[2]=d*m+f*_+p*b,i[5]=d*h+f*v+p*x,i[8]=d*g+f*y+p*S,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],n=e[1],r=e[2],i=e[3],a=e[4],o=e[5],s=e[6],c=e[7],l=e[8];return t*a*l-t*o*c-n*i*l+n*o*s+r*i*c-r*a*s}invert(){let e=this.elements,t=e[0],n=e[1],r=e[2],i=e[3],a=e[4],o=e[5],s=e[6],c=e[7],l=e[8],u=l*a-o*c,d=o*s-l*i,f=c*i-a*s,p=t*u+n*d+r*f;if(p===0)return this.set(0,0,0,0,0,0,0,0,0);let m=1/p;return e[0]=u*m,e[1]=(r*c-l*n)*m,e[2]=(o*n-r*a)*m,e[3]=d*m,e[4]=(l*t-r*s)*m,e[5]=(r*i-o*t)*m,e[6]=f*m,e[7]=(n*s-c*t)*m,e[8]=(a*t-n*i)*m,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,n,r,i,a,o){let s=Math.cos(i),c=Math.sin(i);return this.set(n*s,n*c,-n*(s*a+c*o)+a+e,-r*c,r*s,-r*(-c*a+s*o)+o+t,0,0,1),this}scale(e,t){return B(`Matrix3: .scale() is deprecated. Use .makeScale() instead.`),this.premultiply(xe.makeScale(e,t)),this}rotate(e){return B(`Matrix3: .rotate() is deprecated. Use .makeRotation() instead.`),this.premultiply(xe.makeRotation(-e)),this}translate(e,t){return B(`Matrix3: .translate() is deprecated. Use .makeTranslation() instead.`),this.premultiply(xe.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,n,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,n=e.elements;for(let e=0;e<9;e++)if(t[e]!==n[e])return!1;return!0}fromArray(e,t=0){for(let n=0;n<9;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){let n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e}clone(){return new this.constructor().fromArray(this.elements)}},xe=new W,Se=new W().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),Ce=new W().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function we(){let e={enabled:!0,workingColorSpace:ee,spaces:{},convert:function(e,t,n){return this.enabled===!1||t===n||!t||!n||(this.spaces[t].transfer===`srgb`&&(e.r=Ee(e.r),e.g=Ee(e.g),e.b=Ee(e.b)),this.spaces[t].primaries!==this.spaces[n].primaries&&(e.applyMatrix3(this.spaces[t].toXYZ),e.applyMatrix3(this.spaces[n].fromXYZ)),this.spaces[n].transfer===`srgb`&&(e.r=De(e.r),e.g=De(e.g),e.b=De(e.b))),e},workingToColorSpace:function(e,t){return this.convert(e,this.workingColorSpace,t)},colorSpaceToWorking:function(e,t){return this.convert(e,t,this.workingColorSpace)},getPrimaries:function(e){return this.spaces[e].primaries},getTransfer:function(e){return e===``?j:this.spaces[e].transfer},getToneMappingMode:function(e){return this.spaces[e].outputColorSpaceConfig.toneMappingMode||`standard`},getLuminanceCoefficients:function(e,t=this.workingColorSpace){return e.fromArray(this.spaces[t].luminanceCoefficients)},define:function(e){Object.assign(this.spaces,e)},_getMatrix:function(e,t,n){return e.copy(this.spaces[n].fromXYZ).multiply(this.spaces[t].toXYZ)},_getDrawingBufferColorSpace:function(e){return this.spaces[e].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(e=this.workingColorSpace){return this.spaces[e].workingColorSpaceConfig.unpackColorSpace}},t=[.64,.33,.3,.6,.15,.06],n=[.2126,.7152,.0722],r=[.3127,.329];return e.define({[ee]:{primaries:t,whitePoint:r,transfer:j,toXYZ:Se,fromXYZ:Ce,luminanceCoefficients:n,workingColorSpaceConfig:{unpackColorSpace:A},outputColorSpaceConfig:{drawingBufferColorSpace:A}},[A]:{primaries:t,whitePoint:r,transfer:M,toXYZ:Se,fromXYZ:Ce,luminanceCoefficients:n,outputColorSpaceConfig:{drawingBufferColorSpace:A}}}),e}var Te=we();function Ee(e){return e<.04045?e*.0773993808:(e*.9478672986+.0521327014)**2.4}function De(e){return e<.0031308?e*12.92:1.055*e**.41666-.055}var Oe,ke=class{static getDataURL(e,t=`image/png`){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>`u`)return e.src;let n;if(e instanceof HTMLCanvasElement)n=e;else{Oe===void 0&&(Oe=I(`canvas`)),Oe.width=e.width,Oe.height=e.height;let t=Oe.getContext(`2d`);e instanceof ImageData?t.putImageData(e,0,0):t.drawImage(e,0,0,e.width,e.height),n=Oe}return n.toDataURL(t)}static sRGBToLinear(e){if(typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<`u`&&e instanceof HTMLCanvasElement||typeof ImageBitmap<`u`&&e instanceof ImageBitmap){let t=I(`canvas`);t.width=e.width,t.height=e.height;let n=t.getContext(`2d`);n.drawImage(e,0,0,e.width,e.height);let r=n.getImageData(0,0,e.width,e.height),i=r.data;for(let e=0;e<i.length;e++)i[e]=Ee(i[e]/255)*255;return n.putImageData(r,0,0),t}if(e.data){let t=e.data.slice(0);for(let e=0;e<t.length;e++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[e]=Math.floor(Ee(t[e]/255)*255):t[e]=Ee(t[e]);return{data:t,width:e.width,height:e.height}}return R(`ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied.`),e}},Ae=0,je=class{constructor(e=null){this.isTextureSource=!0,Object.defineProperty(this,"id",{value:Ae++}),this.uuid=de(),this.data=e,this.dataReady=!0,this.version=0}getSize(e){let t=this.data;return typeof HTMLVideoElement<`u`&&t instanceof HTMLVideoElement?e.set(t.videoWidth,t.videoHeight,0):typeof VideoFrame<`u`&&t instanceof VideoFrame?e.set(t.displayWidth,t.displayHeight,0):t===null?e.set(0,0,0):e.set(t.width||0,t.height||0,t.depth||0),e}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e==`string`;if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let n={uuid:this.uuid,url:``},r=this.data;if(r!==null){let e;if(Array.isArray(r)){e=[];for(let t=0,n=r.length;t<n;t++)r[t].isDataTexture?e.push(Me(r[t].image)):e.push(Me(r[t]))}else e=Me(r);n.url=e}return t||(e.images[this.uuid]=n),n}};function Me(e){return typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<`u`&&e instanceof HTMLCanvasElement||typeof ImageBitmap<`u`&&e instanceof ImageBitmap?ke.getDataURL(e):e.data?{data:Array.from(e.data),width:e.width,height:e.height,type:e.data.constructor.name}:(R(`Texture: Unable to serialize Texture.`),{})}var Ne=0,G=new U,Pe=class r extends se{constructor(e=r.DEFAULT_IMAGE,n=r.DEFAULT_MAPPING,i=t,c=t,l=a,u=o,d=h,f=s,p=r.DEFAULT_ANISOTROPY,m=``){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:Ne++}),this.uuid=de(),this.name=``,this.source=new je(e),this.mipmaps=[],this.mapping=n,this.channel=0,this.wrapS=i,this.wrapT=c,this.magFilter=l,this.minFilter=u,this.anisotropy=p,this.format=d,this.internalFormat=null,this.type=f,this.offset=new H(0,0),this.repeat=new H(1,1),this.center=new H(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new W,this.generateMipmaps=!0,this.mipmapsAutoUpdate=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=m,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(e&&e.depth&&e.depth>1),this.pmremVersion=0,this.isPMREMTexture=!1,this.normalized=!1}get width(){return this.source.getSize(G).x}get height(){return this.source.getSize(G).y}get depth(){return this.source.getSize(G).z}get image(){return this.source.data}set image(e){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.normalized=e.normalized,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.mipmapsAutoUpdate=e.mipmapsAutoUpdate,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.renderTarget=e.renderTarget,this.isRenderTargetTexture=e.isRenderTargetTexture,this.isPMREMTexture=e.isPMREMTexture,this.isArrayTexture=e.isArrayTexture,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}setValues(e){for(let t in e){let n=e[t];if(n===void 0){R(`Texture.setValues(): parameter '${t}' has value of undefined.`);continue}let r=this[t];r===void 0?R(`Texture.setValues(): property '${t}' does not exist.`):r&&n&&r.isVector2&&n.isVector2||r&&n&&r.isVector3&&n.isVector3||r&&n&&r.isMatrix3&&n.isMatrix3?r.copy(n):this[t]=n}}toJSON(e){let t=e===void 0||typeof e==`string`;if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let n={metadata:{version:4.7,type:`Texture`,generator:`Texture.toJSON`},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,normalized:this.normalized,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,mipmapsAutoUpdate:this.mipmapsAutoUpdate,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(n.userData=this.userData),t||(e.textures[this.uuid]=n),n}dispose(){this.dispatchEvent({type:`dispose`})}transformUv(r){if(this.mapping!==300)return r;if(r.applyMatrix3(this.matrix),r.x<0||r.x>1)switch(this.wrapS){case e:r.x-=Math.floor(r.x);break;case t:r.x=r.x<0?0:1;break;case n:Math.abs(Math.floor(r.x)%2)===1?r.x=Math.ceil(r.x)-r.x:r.x-=Math.floor(r.x)}if(r.y<0||r.y>1)switch(this.wrapT){case e:r.y-=Math.floor(r.y);break;case t:r.y=r.y<0?0:1;break;case n:Math.abs(Math.floor(r.y)%2)===1?r.y=Math.ceil(r.y)-r.y:r.y-=Math.floor(r.y)}return this.flipY&&(r.y=1-r.y),r}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}};Pe.DEFAULT_IMAGE=null,Pe.DEFAULT_MAPPING=300,Pe.DEFAULT_ANISOTROPY=1;var Fe=class{static{this.prototype.isVector4=!0}constructor(e=0,t=0,n=0,r=1){this.x=e,this.y=t,this.z=n,this.w=r}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,n,r){return this.x=e,this.y=t,this.z=n,this.w=r,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw Error(`THREE.Vector4: index is out of range: `+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw Error(`THREE.Vector4: index is out of range: `+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w===void 0?1:e.w,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,n=this.y,r=this.z,i=this.w,a=e.elements;return this.x=a[0]*t+a[4]*n+a[8]*r+a[12]*i,this.y=a[1]*t+a[5]*n+a[9]*r+a[13]*i,this.z=a[2]*t+a[6]*n+a[10]*r+a[14]*i,this.w=a[3]*t+a[7]*n+a[11]*r+a[15]*i,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){let t=V(e.w,-1,1);this.w=2*Math.acos(t);let n=Math.sqrt(1-t*t);return n<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/n,this.y=e.y/n,this.z=e.z/n),this}setAxisAngleFromRotationMatrix(e){let t,n,r,i,a=.01,o=.1,s=e.elements,c=s[0],l=s[4],u=s[8],d=s[1],f=s[5],p=s[9],m=s[2],h=s[6],g=s[10];if(Math.abs(l-d)<a&&Math.abs(u-m)<a&&Math.abs(p-h)<a){if(Math.abs(l+d)<o&&Math.abs(u+m)<o&&Math.abs(p+h)<o&&Math.abs(c+f+g-3)<o)return this.set(1,0,0,0),this;t=Math.PI;let e=(c+1)/2,s=(f+1)/2,_=(g+1)/2,v=(l+d)/4,y=(u+m)/4,b=(p+h)/4;return e>s&&e>_?e<a?(n=0,r=.707106781,i=.707106781):(n=Math.sqrt(e),r=v/n,i=y/n):s>_?s<a?(n=.707106781,r=0,i=.707106781):(r=Math.sqrt(s),n=v/r,i=b/r):_<a?(n=.707106781,r=.707106781,i=0):(i=Math.sqrt(_),n=y/i,r=b/i),this.set(n,r,i,t),this}let _=Math.sqrt((h-p)*(h-p)+(u-m)*(u-m)+(d-l)*(d-l));return Math.abs(_)<.001&&(_=1),this.x=(h-p)/_,this.y=(u-m)/_,this.z=(d-l)/_,this.w=Math.acos((c+f+g-1)/2),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=V(this.x,e.x,t.x),this.y=V(this.y,e.y,t.y),this.z=V(this.z,e.z,t.z),this.w=V(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=V(this.x,e,t),this.y=V(this.y,e,t),this.z=V(this.z,e,t),this.w=V(this.w,e,t),this}clampLength(e,t){let n=this.length();return this.divideScalar(n||1).multiplyScalar(V(n,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,n){return this.x=e.x+(t.x-e.x)*n,this.y=e.y+(t.y-e.y)*n,this.z=e.z+(t.z-e.z)*n,this.w=e.w+(t.w-e.w)*n,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},Ie=class extends se{constructor(e=1,t=1,n={}){super(),n=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:a,depthBuffer:!0,stencilBuffer:!1,resolveColorBuffer:!0,resolveDepthBuffer:!0,resolveStencilBuffer:!0,storeMultisampledColorBuffer:!0,storeMultisampledDepthBuffer:!0,storeMultisampledStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1,useArrayDepthTexture:!1},n),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=n.depth,this.scissor=new Fe(0,0,e,t),this.scissorTest=!1,this.viewport=new Fe(0,0,e,t),this.textures=[];let r=n.count;for(let i=0;i<r;i++)this.textures[i]=new Pe({width:e,height:t,depth:n.depth}),this.textures[i].isRenderTargetTexture=!0,this.textures[i].renderTarget=this;this._setTextureOptions(n),this.depthBuffer=n.depthBuffer,this.stencilBuffer=n.stencilBuffer,this.resolveColorBuffer=n.resolveColorBuffer,this.resolveDepthBuffer=n.resolveDepthBuffer,this.resolveStencilBuffer=n.resolveStencilBuffer,this.storeMultisampledColorBuffer=n.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=n.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=n.storeMultisampledStencilBuffer,this._depthTexture=null,this.depthTexture=n.depthTexture,this.samples=n.samples,this.multiview=n.multiview,this.useArrayDepthTexture=n.useArrayDepthTexture}_setTextureOptions(e={}){let t={minFilter:a,generateMipmaps:!1,flipY:!1,internalFormat:null};e.mapping!==void 0&&(t.mapping=e.mapping),e.wrapS!==void 0&&(t.wrapS=e.wrapS),e.wrapT!==void 0&&(t.wrapT=e.wrapT),e.wrapR!==void 0&&(t.wrapR=e.wrapR),e.magFilter!==void 0&&(t.magFilter=e.magFilter),e.minFilter!==void 0&&(t.minFilter=e.minFilter),e.format!==void 0&&(t.format=e.format),e.type!==void 0&&(t.type=e.type),e.anisotropy!==void 0&&(t.anisotropy=e.anisotropy),e.colorSpace!==void 0&&(t.colorSpace=e.colorSpace),e.flipY!==void 0&&(t.flipY=e.flipY),e.generateMipmaps!==void 0&&(t.generateMipmaps=e.generateMipmaps),e.mipmapsAutoUpdate!==void 0&&(t.mipmapsAutoUpdate=e.mipmapsAutoUpdate),e.internalFormat!==void 0&&(t.internalFormat=e.internalFormat);for(let e=0;e<this.textures.length;e++)this.textures[e].setValues(t)}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}set depthTexture(e){this._depthTexture!==null&&this._depthTexture.renderTarget===this&&(this._depthTexture.renderTarget=null),e!==null&&e.renderTarget===null&&(e.renderTarget=this),this._depthTexture=e}get depthTexture(){return this._depthTexture}setSize(e,t,n=1){if(this.width!==e||this.height!==t||this.depth!==n){this.width=e,this.height=t,this.depth=n;for(let r=0,i=this.textures.length;r<i;r++){let i=this.textures[r],a=i.images?i.images[0]:i.image;a.width=e,a.height=t,a.depth=n,i.isData3DTexture!==!0&&(i.isArrayTexture=a.depth>1)}let r=this._depthTexture;this.textures.length===0&&r!==null&&r.renderTarget===this&&(r.image.width=e,r.image.height=t,r.image.depth=n),this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let t=0,n=e.textures.length;t<n;t++){this.textures[t]=e.textures[t].clone(),this.textures[t].isRenderTargetTexture=!0,this.textures[t].renderTarget=this;let n=Object.assign({},e.textures[t].image);this.textures[t].source=new je(n)}if(this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveColorBuffer=e.resolveColorBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,this.storeMultisampledColorBuffer=e.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=e.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=e.storeMultisampledStencilBuffer,e.depthTexture!==null){if(e.depthTexture.renderTarget===e){let t=e.depthTexture.clone();t.renderTarget=null,this.depthTexture=t}else this.depthTexture=e.depthTexture}else this.depthTexture=null;return this.samples=e.samples,this.multiview=e.multiview,this.useArrayDepthTexture=e.useArrayDepthTexture,this}dispose(){this.dispatchEvent({type:`dispose`})}},Le=class extends Ie{constructor(e=1,t=1,n={}){super(e,t,n),this.isWebGLRenderTarget=!0}},Re=class extends Pe{constructor(e=null,n=1,i=1,a=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:n,height:i,depth:a},this.magFilter=r,this.minFilter=r,this.wrapR=t,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}},K=class extends Pe{constructor(e=null,n=1,i=1,a=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:n,height:i,depth:a},this.magFilter=r,this.minFilter=r,this.wrapR=t,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}},ze=class e{static{this.prototype.isMatrix4=!0}constructor(e,t,n,r,i,a,o,s,c,l,u,d,f,p,m,h){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,n,r,i,a,o,s,c,l,u,d,f,p,m,h)}set(e,t,n,r,i,a,o,s,c,l,u,d,f,p,m,h){let g=this.elements;return g[0]=e,g[4]=t,g[8]=n,g[12]=r,g[1]=i,g[5]=a,g[9]=o,g[13]=s,g[2]=c,g[6]=l,g[10]=u,g[14]=d,g[3]=f,g[7]=p,g[11]=m,g[15]=h,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new e().fromArray(this.elements)}copy(e){let t=this.elements,n=e.elements;return t[0]=n[0],t[1]=n[1],t[2]=n[2],t[3]=n[3],t[4]=n[4],t[5]=n[5],t[6]=n[6],t[7]=n[7],t[8]=n[8],t[9]=n[9],t[10]=n[10],t[11]=n[11],t[12]=n[12],t[13]=n[13],t[14]=n[14],t[15]=n[15],this}copyPosition(e){let t=this.elements,n=e.elements;return t[12]=n[12],t[13]=n[13],t[14]=n[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,n){return this.determinantAffine()===0?(e.set(1,0,0),t.set(0,1,0),n.set(0,0,1),this):(e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),n.setFromMatrixColumn(this,2),this)}makeBasis(e,t,n){return this.set(e.x,t.x,n.x,0,e.y,t.y,n.y,0,e.z,t.z,n.z,0,0,0,0,1),this}extractRotation(e){if(e.determinantAffine()===0)return this.identity();let t=this.elements,n=e.elements,r=1/Be.setFromMatrixColumn(e,0).length(),i=1/Be.setFromMatrixColumn(e,1).length(),a=1/Be.setFromMatrixColumn(e,2).length();return t[0]=n[0]*r,t[1]=n[1]*r,t[2]=n[2]*r,t[3]=0,t[4]=n[4]*i,t[5]=n[5]*i,t[6]=n[6]*i,t[7]=0,t[8]=n[8]*a,t[9]=n[9]*a,t[10]=n[10]*a,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,n=e.x,r=e.y,i=e.z,a=Math.cos(n),o=Math.sin(n),s=Math.cos(r),c=Math.sin(r),l=Math.cos(i),u=Math.sin(i);if(e.order===`XYZ`){let e=a*l,n=a*u,r=o*l,i=o*u;t[0]=s*l,t[4]=-s*u,t[8]=c,t[1]=n+r*c,t[5]=e-i*c,t[9]=-o*s,t[2]=i-e*c,t[6]=r+n*c,t[10]=a*s}else if(e.order===`YXZ`){let e=s*l,n=s*u,r=c*l,i=c*u;t[0]=e+i*o,t[4]=r*o-n,t[8]=a*c,t[1]=a*u,t[5]=a*l,t[9]=-o,t[2]=n*o-r,t[6]=i+e*o,t[10]=a*s}else if(e.order===`ZXY`){let e=s*l,n=s*u,r=c*l,i=c*u;t[0]=e-i*o,t[4]=-a*u,t[8]=r+n*o,t[1]=n+r*o,t[5]=a*l,t[9]=i-e*o,t[2]=-a*c,t[6]=o,t[10]=a*s}else if(e.order===`ZYX`){let e=a*l,n=a*u,r=o*l,i=o*u;t[0]=s*l,t[4]=r*c-n,t[8]=e*c+i,t[1]=s*u,t[5]=i*c+e,t[9]=n*c-r,t[2]=-c,t[6]=o*s,t[10]=a*s}else if(e.order===`YZX`){let e=a*s,n=a*c,r=o*s,i=o*c;t[0]=s*l,t[4]=i-e*u,t[8]=r*u+n,t[1]=u,t[5]=a*l,t[9]=-o*l,t[2]=-c*l,t[6]=n*u+r,t[10]=e-i*u}else if(e.order===`XZY`){let e=a*s,n=a*c,r=o*s,i=o*c;t[0]=s*l,t[4]=-u,t[8]=c*l,t[1]=e*u+i,t[5]=a*l,t[9]=n*u-r,t[2]=r*u-n,t[6]=o*l,t[10]=i*u+e}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(Ve,e,He)}lookAt(e,t,n){let r=this.elements;return Ge.subVectors(e,t),Ge.lengthSq()===0&&(Ge.z=1),Ge.normalize(),Ue.crossVectors(n,Ge),Ue.lengthSq()===0&&(Math.abs(n.z)===1?Ge.x+=1e-4:Ge.z+=1e-4,Ge.normalize(),Ue.crossVectors(n,Ge)),Ue.normalize(),We.crossVectors(Ge,Ue),r[0]=Ue.x,r[4]=We.x,r[8]=Ge.x,r[1]=Ue.y,r[5]=We.y,r[9]=Ge.y,r[2]=Ue.z,r[6]=We.z,r[10]=Ge.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let n=e.elements,r=t.elements,i=this.elements,a=n[0],o=n[4],s=n[8],c=n[12],l=n[1],u=n[5],d=n[9],f=n[13],p=n[2],m=n[6],h=n[10],g=n[14],_=n[3],v=n[7],y=n[11],b=n[15],x=r[0],S=r[4],C=r[8],w=r[12],T=r[1],E=r[5],D=r[9],O=r[13],k=r[2],A=r[6],ee=r[10],j=r[14],M=r[3],N=r[7],P=r[11],te=r[15];return i[0]=a*x+o*T+s*k+c*M,i[4]=a*S+o*E+s*A+c*N,i[8]=a*C+o*D+s*ee+c*P,i[12]=a*w+o*O+s*j+c*te,i[1]=l*x+u*T+d*k+f*M,i[5]=l*S+u*E+d*A+f*N,i[9]=l*C+u*D+d*ee+f*P,i[13]=l*w+u*O+d*j+f*te,i[2]=p*x+m*T+h*k+g*M,i[6]=p*S+m*E+h*A+g*N,i[10]=p*C+m*D+h*ee+g*P,i[14]=p*w+m*O+h*j+g*te,i[3]=_*x+v*T+y*k+b*M,i[7]=_*S+v*E+y*A+b*N,i[11]=_*C+v*D+y*ee+b*P,i[15]=_*w+v*O+y*j+b*te,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],n=e[4],r=e[8],i=e[12],a=e[1],o=e[5],s=e[9],c=e[13],l=e[2],u=e[6],d=e[10],f=e[14],p=e[3],m=e[7],h=e[11],g=e[15],_=s*f-c*d,v=o*f-c*u,y=o*d-s*u,b=a*f-c*l,x=a*d-s*l,S=a*u-o*l;return t*(m*_-h*v+g*y)-n*(p*_-h*b+g*x)+r*(p*v-m*b+g*S)-i*(p*y-m*x+h*S)}determinantAffine(){let e=this.elements,t=e[0],n=e[4],r=e[8],i=e[1],a=e[5],o=e[9],s=e[2],c=e[6],l=e[10];return t*(a*l-o*c)-n*(i*l-o*s)+r*(i*c-a*s)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,n){let r=this.elements;return e.isVector3?(r[12]=e.x,r[13]=e.y,r[14]=e.z):(r[12]=e,r[13]=t,r[14]=n),this}invert(){let e=this.elements,t=e[0],n=e[1],r=e[2],i=e[3],a=e[4],o=e[5],s=e[6],c=e[7],l=e[8],u=e[9],d=e[10],f=e[11],p=e[12],m=e[13],h=e[14],g=e[15],_=t*o-n*a,v=t*s-r*a,y=t*c-i*a,b=n*s-r*o,x=n*c-i*o,S=r*c-i*s,C=l*m-u*p,w=l*h-d*p,T=l*g-f*p,E=u*h-d*m,D=u*g-f*m,O=d*g-f*h,k=_*O-v*D+y*E+b*T-x*w+S*C;if(k===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let A=1/k;return e[0]=(o*O-s*D+c*E)*A,e[1]=(r*D-n*O-i*E)*A,e[2]=(m*S-h*x+g*b)*A,e[3]=(d*x-u*S-f*b)*A,e[4]=(s*T-a*O-c*w)*A,e[5]=(t*O-r*T+i*w)*A,e[6]=(h*y-p*S-g*v)*A,e[7]=(l*S-d*y+f*v)*A,e[8]=(a*D-o*T+c*C)*A,e[9]=(n*T-t*D-i*C)*A,e[10]=(p*x-m*y+g*_)*A,e[11]=(u*y-l*x-f*_)*A,e[12]=(o*w-a*E-s*C)*A,e[13]=(t*E-n*w+r*C)*A,e[14]=(m*v-p*b-h*_)*A,e[15]=(l*b-u*v+d*_)*A,this}scale(e){let t=this.elements,n=e.x,r=e.y,i=e.z;return t[0]*=n,t[4]*=r,t[8]*=i,t[1]*=n,t[5]*=r,t[9]*=i,t[2]*=n,t[6]*=r,t[10]*=i,t[3]*=n,t[7]*=r,t[11]*=i,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],n=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],r=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,n,r))}makeTranslation(e,t,n){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,n,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),n=Math.sin(e);return this.set(1,0,0,0,0,t,-n,0,0,n,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,0,n,0,0,1,0,0,-n,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),n=Math.sin(e);return this.set(t,-n,0,0,n,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let n=Math.cos(t),r=Math.sin(t),i=1-n,a=e.x,o=e.y,s=e.z,c=i*a,l=i*o;return this.set(c*a+n,c*o-r*s,c*s+r*o,0,c*o+r*s,l*o+n,l*s-r*a,0,c*s-r*o,l*s+r*a,i*s*s+n,0,0,0,0,1),this}makeScale(e,t,n){return this.set(e,0,0,0,0,t,0,0,0,0,n,0,0,0,0,1),this}makeShear(e,t,n,r,i,a){return this.set(1,n,i,0,e,1,a,0,t,r,1,0,0,0,0,1),this}compose(e,t,n){let r=this.elements,i=t._x,a=t._y,o=t._z,s=t._w,c=i+i,l=a+a,u=o+o,d=i*c,f=i*l,p=i*u,m=a*l,h=a*u,g=o*u,_=s*c,v=s*l,y=s*u,b=n.x,x=n.y,S=n.z;return r[0]=(1-(m+g))*b,r[1]=(f+y)*b,r[2]=(p-v)*b,r[3]=0,r[4]=(f-y)*x,r[5]=(1-(d+g))*x,r[6]=(h+_)*x,r[7]=0,r[8]=(p+v)*S,r[9]=(h-_)*S,r[10]=(1-(d+m))*S,r[11]=0,r[12]=e.x,r[13]=e.y,r[14]=e.z,r[15]=1,this}decompose(e,t,n){let r=this.elements;e.x=r[12],e.y=r[13],e.z=r[14];let i=this.determinantAffine();if(i===0)return n.set(1,1,1),t.identity(),this;let a=Be.set(r[0],r[1],r[2]).length(),o=Be.set(r[4],r[5],r[6]).length(),s=Be.set(r[8],r[9],r[10]).length();i<0&&(a=-a),q.copy(this);let c=1/a,l=1/o,u=1/s;return q.elements[0]*=c,q.elements[1]*=c,q.elements[2]*=c,q.elements[4]*=l,q.elements[5]*=l,q.elements[6]*=l,q.elements[8]*=u,q.elements[9]*=u,q.elements[10]*=u,t.setFromRotationMatrix(q),n.x=a,n.y=o,n.z=s,this}makePerspective(e,t,n,r,i,a,o=P,s=!1){let c=this.elements,l=2*i/(t-e),u=2*i/(n-r),d=(t+e)/(t-e),f=(n+r)/(n-r),p,m;if(s)p=i/(a-i),m=a*i/(a-i);else if(o===2e3)p=-(a+i)/(a-i),m=-2*a*i/(a-i);else if(o===2001)p=-a/(a-i),m=-a*i/(a-i);else throw Error(`THREE.Matrix4.makePerspective(): Invalid coordinate system: `+o);return c[0]=l,c[4]=0,c[8]=d,c[12]=0,c[1]=0,c[5]=u,c[9]=f,c[13]=0,c[2]=0,c[6]=0,c[10]=p,c[14]=m,c[3]=0,c[7]=0,c[11]=-1,c[15]=0,this}makeOrthographic(e,t,n,r,i,a,o=P,s=!1){let c=this.elements,l=2/(t-e),u=2/(n-r),d=-(t+e)/(t-e),f=-(n+r)/(n-r),p,m;if(s)p=1/(a-i),m=a/(a-i);else if(o===2e3)p=-2/(a-i),m=-(a+i)/(a-i);else if(o===2001)p=-1/(a-i),m=-i/(a-i);else throw Error(`THREE.Matrix4.makeOrthographic(): Invalid coordinate system: `+o);return c[0]=l,c[4]=0,c[8]=0,c[12]=d,c[1]=0,c[5]=u,c[9]=0,c[13]=f,c[2]=0,c[6]=0,c[10]=p,c[14]=m,c[3]=0,c[7]=0,c[11]=0,c[15]=1,this}equals(e){let t=this.elements,n=e.elements;for(let e=0;e<16;e++)if(t[e]!==n[e])return!1;return!0}fromArray(e,t=0){for(let n=0;n<16;n++)this.elements[n]=e[n+t];return this}toArray(e=[],t=0){let n=this.elements;return e[t]=n[0],e[t+1]=n[1],e[t+2]=n[2],e[t+3]=n[3],e[t+4]=n[4],e[t+5]=n[5],e[t+6]=n[6],e[t+7]=n[7],e[t+8]=n[8],e[t+9]=n[9],e[t+10]=n[10],e[t+11]=n[11],e[t+12]=n[12],e[t+13]=n[13],e[t+14]=n[14],e[t+15]=n[15],e}},Be=new U,q=new ze,Ve=new U(0,0,0),He=new U(1,1,1),Ue=new U,We=new U,Ge=new U,Ke=new ze,qe=new ve,Je=class e{constructor(t=0,n=0,r=0,i=e.DEFAULT_ORDER){this.isEuler=!0,this._x=t,this._y=n,this._z=r,this._order=i}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,n,r=this._order){return this._x=e,this._y=t,this._z=n,this._order=r,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,n=!0){let r=e.elements,i=r[0],a=r[4],o=r[8],s=r[1],c=r[5],l=r[9],u=r[2],d=r[6],f=r[10];switch(t){case`XYZ`:this._y=Math.asin(V(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(-l,f),this._z=Math.atan2(-a,i)):(this._x=Math.atan2(d,c),this._z=0);break;case`YXZ`:this._x=Math.asin(-V(l,-1,1)),Math.abs(l)<.9999999?(this._y=Math.atan2(o,f),this._z=Math.atan2(s,c)):(this._y=Math.atan2(-u,i),this._z=0);break;case`ZXY`:this._x=Math.asin(V(d,-1,1)),Math.abs(d)<.9999999?(this._y=Math.atan2(-u,f),this._z=Math.atan2(-a,c)):(this._y=0,this._z=Math.atan2(s,i));break;case`ZYX`:this._y=Math.asin(-V(u,-1,1)),Math.abs(u)<.9999999?(this._x=Math.atan2(d,f),this._z=Math.atan2(s,i)):(this._x=0,this._z=Math.atan2(-a,c));break;case`YZX`:this._z=Math.asin(V(s,-1,1)),Math.abs(s)<.9999999?(this._x=Math.atan2(-l,c),this._y=Math.atan2(-u,i)):(this._x=0,this._y=Math.atan2(o,f));break;case`XZY`:this._z=Math.asin(-V(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(d,c),this._y=Math.atan2(o,i)):(this._x=Math.atan2(-l,f),this._y=0);break;default:R(`Euler: .setFromRotationMatrix() encountered an unknown order: `+t)}return this._order=t,n===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,n){return Ke.makeRotationFromQuaternion(e),this.setFromRotationMatrix(Ke,t,n)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return qe.setFromEuler(this),this.setFromQuaternion(qe,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Je.DEFAULT_ORDER=`XYZ`;var Ye=class{constructor(){this.mask=1}set(e){this.mask=1<<e>>>0}enable(e){this.mask|=1<<e}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e}disable(e){this.mask&=~(1<<e)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return!!(this.mask&1<<e)}},Xe=0,Ze=new U,Qe=new ve,$e=new ze,et=new U,tt=new U,nt=new U,rt=new ve,it=new U(1,0,0),at=new U(0,1,0),ot=new U(0,0,1),st={type:`added`},ct={type:`removed`},lt={type:`childadded`,child:null},ut={type:`childremoved`,child:null},dt=!0,ft=!0,pt=class e extends se{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:Xe++}),this.uuid=de(),this.name=``,this.type=`Object3D`,this.parent=null,this.children=[],this.up=e.DEFAULT_UP.clone();let t=new U,n=new Je,r=new ve,i=new U(1,1,1);function a(){r.setFromEuler(n,!1)}function o(){n.setFromQuaternion(r,void 0,!1)}n._onChange(a),r._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:t},rotation:{configurable:!0,enumerable:!0,value:n},quaternion:{configurable:!0,enumerable:!0,value:r},scale:{configurable:!0,enumerable:!0,value:i},modelViewMatrix:{value:new ze},normalMatrix:{value:new W}}),this.matrix=new ze,this.matrixWorld=new ze,this.matrixAutoUpdate=dt,this.matrixWorldAutoUpdate=ft,this.matrixWorldNeedsUpdate=!1,this.layers=new Ye,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.static=!1,this.userData={},this.pivot=null}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale),this.pivot!==null&&this.position.copy(this.pivot).applyMatrix4(this.matrix).sub(this.pivot)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return Qe.setFromAxisAngle(e,t),this.quaternion.multiply(Qe),this}rotateOnWorldAxis(e,t){return Qe.setFromAxisAngle(e,t),this.quaternion.premultiply(Qe),this}rotateX(e){return this.rotateOnAxis(it,e)}rotateY(e){return this.rotateOnAxis(at,e)}rotateZ(e){return this.rotateOnAxis(ot,e)}translateOnAxis(e,t){return Ze.copy(e).applyQuaternion(this.quaternion),this.position.add(Ze.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(it,e)}translateY(e){return this.translateOnAxis(at,e)}translateZ(e){return this.translateOnAxis(ot,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4($e.copy(this.matrixWorld).invert())}lookAt(e,t,n){e.isVector3?et.copy(e):et.set(e,t,n);let r=this.parent;this.updateWorldMatrix(!0,!1),tt.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?$e.lookAt(tt,et,this.up):$e.lookAt(et,tt,this.up),this.quaternion.setFromRotationMatrix($e),r&&($e.extractRotation(r.matrixWorld),Qe.setFromRotationMatrix($e),this.quaternion.premultiply(Qe.invert()))}add(e){if(arguments.length>1){for(let e=0;e<arguments.length;e++)this.add(arguments[e]);return this}return e===this?(z(`Object3D.add: object can't be added as a child of itself.`,e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(st),lt.child=e,this.dispatchEvent(lt),lt.child=null):z(`Object3D.add: object not an instance of THREE.Object3D.`,e),this)}remove(e){if(arguments.length>1){for(let e=0;e<arguments.length;e++)this.remove(arguments[e]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(ct),ut.child=e,this.dispatchEvent(ut),ut.child=null),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),$e.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),$e.multiply(e.parent.matrixWorld)),e.applyMatrix4($e),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(st),lt.child=e,this.dispatchEvent(lt),lt.child=null,this}getObjectById(e){return this.getObjectByProperty(`id`,e)}getObjectByName(e){return this.getObjectByProperty(`name`,e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let n=0,r=this.children.length;n<r;n++){let r=this.children[n].getObjectByProperty(e,t);if(r!==void 0)return r}}getObjectsByProperty(e,t,n=[]){this[e]===t&&n.push(this);let r=this.children;for(let i=0,a=r.length;i<a;i++)r[i].getObjectsByProperty(e,t,n);return n}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(tt,e,nt),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(tt,rt,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}intersectsFrustum(){return!0}traverse(e){e(this);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale);let e=this.pivot;if(e!==null){let t=e.x,n=e.y,r=e.z,i=this.matrix.elements;i[12]+=t-i[0]*t-i[4]*n-i[8]*r,i[13]+=n-i[1]*t-i[5]*n-i[9]*r,i[14]+=r-i[2]*t-i[6]*n-i[10]*r}this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let n=0,r=t.length;n<r;n++)t[n].updateMatrixWorld(e)}updateWorldMatrix(e,t,n=!1){let r=this.parent;if(e===!0&&r!==null&&r.updateWorldMatrix(!0,!1)===!0&&(n=!0),this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||n)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,n=!0),t===!0){let e=this.children;for(let t=0,r=e.length;t<r;t++)e[t].updateWorldMatrix(!1,!0,n)}return n}toJSON(e){let t=e===void 0||typeof e==`string`,n={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},n.metadata={version:4.7,type:`Object`,generator:`Object3D.toJSON`});let r={};r.uuid=this.uuid,r.type=this.type,r.name=this.name,r.castShadow=this.castShadow,r.receiveShadow=this.receiveShadow,r.visible=this.visible,r.frustumCulled=this.frustumCulled,r.renderOrder=this.renderOrder,r.static=this.static,r.matrixAutoUpdate=this.matrixAutoUpdate,r.matrixWorldAutoUpdate=this.matrixWorldAutoUpdate,Object.keys(this.userData).length>0&&(r.userData=this.userData),r.layers=this.layers.mask,r.matrix=this.matrix.toArray(),r.up=this.up.toArray(),this.pivot!==null&&(r.pivot=this.pivot.toArray()),this.morphTargetDictionary!==void 0&&(r.morphTargetDictionary=Object.assign({},this.morphTargetDictionary)),this.morphTargetInfluences!==void 0&&(r.morphTargetInfluences=this.morphTargetInfluences.slice()),this.isMesh&&(r.count=this.count),this.isInstancedMesh&&(r.type=`InstancedMesh`,r.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(r.instanceColor=this.instanceColor.toJSON()),this.morphTexture!==null&&(r.morphTexture=this.morphTexture.toJSON(e))),this.isBatchedMesh&&(r.type=`BatchedMesh`,r.perObjectFrustumCulled=this.perObjectFrustumCulled,r.sortObjects=this.sortObjects,r.drawRanges=this._drawRanges,r.reservedRanges=this._reservedRanges,r.geometryInfo=this._geometryInfo.map(e=>({...e,boundingBox:e.boundingBox?e.boundingBox.toJSON():void 0,boundingSphere:e.boundingSphere?e.boundingSphere.toJSON():void 0})),r.instanceInfo=this._instanceInfo.map(e=>({...e})),r.availableInstanceIds=this._availableInstanceIds.slice(),r.availableGeometryIds=this._availableGeometryIds.slice(),r.nextIndexStart=this._nextIndexStart,r.nextVertexStart=this._nextVertexStart,r.geometryCount=this._geometryCount,r.maxInstanceCount=this._maxInstanceCount,r.maxVertexCount=this._maxVertexCount,r.maxIndexCount=this._maxIndexCount,r.geometryInitialized=this._geometryInitialized,r.matricesTexture=this._matricesTexture.toJSON(e),r.indirectTexture=this._indirectTexture.toJSON(e),this._colorsTexture!==null&&(r.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(r.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(r.boundingBox=this.boundingBox.toJSON()));function i(t,n){return t[n.uuid]===void 0&&(t[n.uuid]=n.toJSON(e)),n.uuid}if(this.isScene)this.background&&(this.background.isColor?r.background=this.background.toJSON():this.background.isTexture&&(r.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(r.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){r.geometry=i(e.geometries,this.geometry);let t=this.geometry.parameters;if(t!==void 0&&t.shapes!==void 0){let n=t.shapes;if(Array.isArray(n))for(let t=0,r=n.length;t<r;t++){let r=n[t];i(e.shapes,r)}else i(e.shapes,n)}}if(this.isSkinnedMesh&&(r.bindMode=this.bindMode,r.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(i(e.skeletons,this.skeleton),r.skeleton=this.skeleton.uuid)),this.material!==void 0){if(Array.isArray(this.material)){let t=[];for(let n=0,r=this.material.length;n<r;n++)t.push(i(e.materials,this.material[n]));r.material=t}else r.material=i(e.materials,this.material)}if(this.children.length>0){r.children=[];for(let t=0;t<this.children.length;t++)r.children.push(this.children[t].toJSON(e).object)}if(this.animations.length>0){r.animations=[];for(let t=0;t<this.animations.length;t++){let n=this.animations[t];r.animations.push(i(e.animations,n))}}if(t){let t=a(e.geometries),r=a(e.materials),i=a(e.textures),o=a(e.images),s=a(e.shapes),c=a(e.skeletons),l=a(e.animations),u=a(e.nodes);t.length>0&&(n.geometries=t),r.length>0&&(n.materials=r),i.length>0&&(n.textures=i),o.length>0&&(n.images=o),s.length>0&&(n.shapes=s),c.length>0&&(n.skeletons=c),l.length>0&&(n.animations=l),u.length>0&&(n.nodes=u)}return n.object=r,n;function a(e){let t=[];for(let n in e){let r=e[n];delete r.metadata,t.push(r)}return t}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.pivot=e.pivot===null?null:e.pivot.clone(),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.static=e.static,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let t=0;t<e.children.length;t++){let n=e.children[t];this.add(n.clone())}return this}dispose(){this.dispatchEvent({type:`dispose`})}static get DEFAULT_MATRIX_AUTO_UPDATE(){return B(`Object3D: "DEFAULT_MATRIX_AUTO_UPDATE" has been deprecated. Set "matrixAutoUpdate" per object instead.`),dt}static set DEFAULT_MATRIX_AUTO_UPDATE(e){B(`Object3D: "DEFAULT_MATRIX_AUTO_UPDATE" has been deprecated. Set "matrixAutoUpdate" per object instead.`),dt=e}static get DEFAULT_MATRIX_WORLD_AUTO_UPDATE(){return B(`Object3D: "DEFAULT_MATRIX_WORLD_AUTO_UPDATE" has been deprecated. Set "matrixWorldAutoUpdate" per object instead.`),ft}static set DEFAULT_MATRIX_WORLD_AUTO_UPDATE(e){B(`Object3D: "DEFAULT_MATRIX_WORLD_AUTO_UPDATE" has been deprecated. Set "matrixWorldAutoUpdate" per object instead.`),ft=e}};pt.DEFAULT_UP=new U(0,1,0);var mt=class extends pt{constructor(){super(),this.isGroup=!0,this.type=`Group`}},ht={type:`move`},gt=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new mt,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new mt,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new U,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new U),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new mt,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new U,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new U,this._grip.eventsEnabled=!1),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let n of e.hand.values())this._getHandJoint(t,n)}return this.dispatchEvent({type:`connected`,data:e}),this}disconnect(e){return this.dispatchEvent({type:`disconnected`,data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,n){let r=null,i=null,a=null,o=this._targetRay,s=this._grip,c=this._hand;if(e&&t.session.visibilityState!==`visible-blurred`){if(c&&e.hand){a=!0;for(let r of e.hand.values()){let e=t.getJointPose(r,n),i=this._getHandJoint(c,r);e!==null&&(i.matrix.fromArray(e.transform.matrix),i.matrix.decompose(i.position,i.quaternion,i.scale),i.matrixWorldNeedsUpdate=!0,i.jointRadius=e.radius),i.visible=e!==null}let r=c.joints[`index-finger-tip`],i=c.joints[`thumb-tip`],o=r.position.distanceTo(i.position);c.inputState.pinching&&o>.025?(c.inputState.pinching=!1,this.dispatchEvent({type:`pinchend`,handedness:e.handedness,target:this})):!c.inputState.pinching&&o<=.015&&(c.inputState.pinching=!0,this.dispatchEvent({type:`pinchstart`,handedness:e.handedness,target:this}))}else s!==null&&e.gripSpace&&(i=t.getPose(e.gripSpace,n),i!==null&&(s.matrix.fromArray(i.transform.matrix),s.matrix.decompose(s.position,s.quaternion,s.scale),s.matrixWorldNeedsUpdate=!0,i.linearVelocity?(s.hasLinearVelocity=!0,s.linearVelocity.copy(i.linearVelocity)):s.hasLinearVelocity=!1,i.angularVelocity?(s.hasAngularVelocity=!0,s.angularVelocity.copy(i.angularVelocity)):s.hasAngularVelocity=!1,s.eventsEnabled&&s.dispatchEvent({type:`gripUpdated`,data:e,target:this})));o!==null&&(r=t.getPose(e.targetRaySpace,n),r===null&&i!==null&&(r=i),r!==null&&(o.matrix.fromArray(r.transform.matrix),o.matrix.decompose(o.position,o.quaternion,o.scale),o.matrixWorldNeedsUpdate=!0,r.linearVelocity?(o.hasLinearVelocity=!0,o.linearVelocity.copy(r.linearVelocity)):o.hasLinearVelocity=!1,r.angularVelocity?(o.hasAngularVelocity=!0,o.angularVelocity.copy(r.angularVelocity)):o.hasAngularVelocity=!1,this.dispatchEvent(ht)))}return o!==null&&(o.visible=r!==null),s!==null&&(s.visible=i!==null),c!==null&&(c.visible=a!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let n=new mt;n.matrixAutoUpdate=!1,n.visible=!1,e.joints[t.jointName]=n,e.add(n)}return e.joints[t.jointName]}},_t={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},vt={h:0,s:0,l:0},yt={h:0,s:0,l:0};function bt(e,t,n){return n<0&&(n+=1),n>1&&--n,n<1/6?e+(t-e)*6*n:n<1/2?t:n<2/3?e+(t-e)*6*(2/3-n):e}var J=class{constructor(e,t,n){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,n)}set(e,t,n){if(t===void 0&&n===void 0){let t=e;t&&t.isColor?this.copy(t):typeof t==`number`?this.setHex(t):typeof t==`string`&&this.setStyle(t)}else this.setRGB(e,t,n);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=A){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,Te.colorSpaceToWorking(this,t),this}setRGB(e,t,n,r=Te.workingColorSpace){return this.r=e,this.g=t,this.b=n,Te.colorSpaceToWorking(this,r),this}setHSL(e,t,n,r=Te.workingColorSpace){if(e=fe(e,1),t=V(t,0,1),n=V(n,0,1),t===0)this.r=this.g=this.b=n;else{let r=n<=.5?n*(1+t):n+t-n*t,i=2*n-r;this.r=bt(i,r,e+1/3),this.g=bt(i,r,e),this.b=bt(i,r,e-1/3)}return Te.colorSpaceToWorking(this,r),this}setStyle(e,t=A){function n(t){t!==void 0&&parseFloat(t)<1&&R(`Color: Alpha component of `+e+` will be ignored.`)}let r;if(r=/^(\w+)\(([^\)]*)\)/.exec(e)){let i,a=r[1],o=r[2];switch(a){case`rgb`:case`rgba`:if(i=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(o))return n(i[4]),this.setRGB(Math.min(255,parseInt(i[1],10))/255,Math.min(255,parseInt(i[2],10))/255,Math.min(255,parseInt(i[3],10))/255,t);if(i=/^\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(o))return n(i[4]),this.setRGB(Math.min(100,parseFloat(i[1]))/100,Math.min(100,parseFloat(i[2]))/100,Math.min(100,parseFloat(i[3]))/100,t);break;case`hsl`:case`hsla`:if(i=/^\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(o))return n(i[4]),this.setHSL(parseFloat(i[1])/360,parseFloat(i[2])/100,parseFloat(i[3])/100,t);break;default:R(`Color: Unknown color model `+e)}}else if(r=/^\#([A-Fa-f\d]+)$/.exec(e)){let n=r[1],i=n.length;if(i===3)return this.setRGB(parseInt(n.charAt(0),16)/15,parseInt(n.charAt(1),16)/15,parseInt(n.charAt(2),16)/15,t);if(i===6)return this.setHex(parseInt(n,16),t);R(`Color: Invalid hex color `+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=A){let n=_t[e.toLowerCase()];return n===void 0?R(`Color: Unknown color `+e):this.setHex(n,t),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=Ee(e.r),this.g=Ee(e.g),this.b=Ee(e.b),this}copyLinearToSRGB(e){return this.r=De(e.r),this.g=De(e.g),this.b=De(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=A){return Te.workingToColorSpace(xt.copy(this),e),Math.round(V(xt.r*255,0,255))*65536+Math.round(V(xt.g*255,0,255))*256+Math.round(V(xt.b*255,0,255))}getHexString(e=A){return(`000000`+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=Te.workingColorSpace){Te.workingToColorSpace(xt.copy(this),t);let n=xt.r,r=xt.g,i=xt.b,a=Math.max(n,r,i),o=Math.min(n,r,i),s,c,l=(o+a)/2;if(o===a)s=0,c=0;else{let e=a-o;switch(c=l<=.5?e/(a+o):e/(2-a-o),a){case n:s=(r-i)/e+(r<i?6:0);break;case r:s=(i-n)/e+2;break;case i:s=(n-r)/e+4}s/=6}return e.h=s,e.s=c,e.l=l,e}getRGB(e,t=Te.workingColorSpace){return Te.workingToColorSpace(xt.copy(this),t),e.r=xt.r,e.g=xt.g,e.b=xt.b,e}getStyle(e=A){Te.workingToColorSpace(xt.copy(this),e);let t=xt.r,n=xt.g,r=xt.b;return e===`srgb`?`rgb(${Math.round(t*255)},${Math.round(n*255)},${Math.round(r*255)})`:`color(${e} ${t.toFixed(3)} ${n.toFixed(3)} ${r.toFixed(3)})`}offsetHSL(e,t,n){return this.getHSL(vt),this.setHSL(vt.h+e,vt.s+t,vt.l+n)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,n){return this.r=e.r+(t.r-e.r)*n,this.g=e.g+(t.g-e.g)*n,this.b=e.b+(t.b-e.b)*n,this}lerpHSL(e,t){this.getHSL(vt),e.getHSL(yt),vt.s===0&&(vt.h=yt.h),yt.s===0&&(yt.h=vt.h);let n=pe(vt.h,yt.h,t),r=pe(vt.s,yt.s,t),i=pe(vt.l,yt.l,t);return this.setHSL(n,r,i),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,n=this.g,r=this.b,i=e.elements;return this.r=i[0]*t+i[3]*n+i[6]*r,this.g=i[1]*t+i[4]*n+i[7]*r,this.b=i[2]*t+i[5]*n+i[8]*r,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},xt=new J;J.NAMES=_t;var St=class e{constructor(e,t=1,n=1e3){this.isFog=!0,this.name=``,this.color=new J(e),this.near=t,this.far=n}clone(){return new e(this.color,this.near,this.far)}toJSON(){return{type:`Fog`,name:this.name,color:this.color.getHex(),near:this.near,far:this.far}}},Ct=class extends pt{constructor(){super(),this.isScene=!0,this.type=`Scene`,this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new Je,this.environmentIntensity=1,this.environmentRotation=new Je,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<`u`&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent(`observe`,{detail:this}))}copy(e,t){return super.copy(e,t),this.background=e.background===null?null:e.background.clone(),this.environment=e.environment===null?null:e.environment.clone(),this.fog=e.fog===null?null:e.fog.clone(),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),this.overrideMaterial=e.overrideMaterial===null?null:e.overrideMaterial.clone(),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),t.object.backgroundBlurriness=this.backgroundBlurriness,t.object.backgroundIntensity=this.backgroundIntensity,t.object.backgroundRotation=this.backgroundRotation.toArray(),t.object.environmentIntensity=this.environmentIntensity,t.object.environmentRotation=this.environmentRotation.toArray(),t}},wt=new U,Tt=new U,Et=new U,Dt=new U,Ot=new U,kt=new U,At=new U,jt=new U,Mt=new U,Nt=new U,Pt=new Fe,Ft=new Fe,It=new Fe,Lt=class e{constructor(e=new U,t=new U,n=new U){this.a=e,this.b=t,this.c=n}static getNormal(e,t,n,r){r.subVectors(n,t),wt.subVectors(e,t),r.cross(wt);let i=r.lengthSq();return i>0?r.multiplyScalar(1/Math.sqrt(i)):r.set(0,0,0)}static getBarycoord(e,t,n,r,i){wt.subVectors(r,t),Tt.subVectors(n,t),Et.subVectors(e,t);let a=wt.dot(wt),o=wt.dot(Tt),s=wt.dot(Et),c=Tt.dot(Tt),l=Tt.dot(Et),u=a*c-o*o;if(u===0)return i.set(0,0,0),null;let d=1/u,f=(c*s-o*l)*d,p=(a*l-o*s)*d;return i.set(1-f-p,p,f)}static containsPoint(e,t,n,r){return this.getBarycoord(e,t,n,r,Dt)!==null&&Dt.x>=0&&Dt.y>=0&&Dt.x+Dt.y<=1}static getInterpolation(e,t,n,r,i,a,o,s){return this.getBarycoord(e,t,n,r,Dt)===null?(s.x=0,s.y=0,`z`in s&&(s.z=0),`w`in s&&(s.w=0),null):(s.setScalar(0),s.addScaledVector(i,Dt.x),s.addScaledVector(a,Dt.y),s.addScaledVector(o,Dt.z),s)}static getInterpolatedAttribute(e,t,n,r,i,a){return Pt.setScalar(0),Ft.setScalar(0),It.setScalar(0),Pt.fromBufferAttribute(e,t),Ft.fromBufferAttribute(e,n),It.fromBufferAttribute(e,r),a.setScalar(0),a.addScaledVector(Pt,i.x),a.addScaledVector(Ft,i.y),a.addScaledVector(It,i.z),a}static isFrontFacing(e,t,n,r){return wt.subVectors(n,t),Tt.subVectors(e,t),wt.cross(Tt).dot(r)<0}set(e,t,n){return this.a.copy(e),this.b.copy(t),this.c.copy(n),this}setFromPointsAndIndices(e,t,n,r){return this.a.copy(e[t]),this.b.copy(e[n]),this.c.copy(e[r]),this}setFromAttributeAndIndices(e,t,n,r){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,n),this.c.fromBufferAttribute(e,r),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return wt.subVectors(this.c,this.b),Tt.subVectors(this.a,this.b),wt.cross(Tt).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(t){return e.getNormal(this.a,this.b,this.c,t)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(t,n){return e.getBarycoord(t,this.a,this.b,this.c,n)}getInterpolation(t,n,r,i,a){return e.getInterpolation(t,this.a,this.b,this.c,n,r,i,a)}containsPoint(t){return e.containsPoint(t,this.a,this.b,this.c)}isFrontFacing(t){return e.isFrontFacing(this.a,this.b,this.c,t)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let n=this.a,r=this.b,i=this.c,a,o;Ot.subVectors(r,n),kt.subVectors(i,n),jt.subVectors(e,n);let s=Ot.dot(jt),c=kt.dot(jt);if(s<=0&&c<=0)return t.copy(n);Mt.subVectors(e,r);let l=Ot.dot(Mt),u=kt.dot(Mt);if(l>=0&&u<=l)return t.copy(r);let d=s*u-l*c;if(d<=0&&s>=0&&l<=0&&s-l>0)return a=s/(s-l),t.copy(n).addScaledVector(Ot,a);Nt.subVectors(e,i);let f=Ot.dot(Nt),p=kt.dot(Nt);if(p>=0&&f<=p)return t.copy(i);let m=f*c-s*p;if(m<=0&&c>=0&&p<=0)return o=c/(c-p),t.copy(n).addScaledVector(kt,o);let h=l*p-f*u;if(h<=0&&u-l>=0&&f-p>=0)return At.subVectors(i,r),o=(u-l)/(u-l+(f-p)),t.copy(r).addScaledVector(At,o);let g=1/(h+m+d);return a=m*g,o=d*g,t.copy(n).addScaledVector(Ot,a).addScaledVector(kt,o)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},Rt=class{constructor(e=new U(1/0,1/0,1/0),t=new U(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t+=3)this.expandByPoint(Bt.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,n=e.count;t<n;t++)this.expandByPoint(Bt.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let n=Bt.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(n),this.max.copy(e).add(n),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let n=e.geometry;if(n!==void 0){let r=n.getAttribute(`position`);if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0&&e.isBatchedMesh!==!0)for(let t=0,n=r.count;t<n;t++)e.isMesh===!0?e.getVertexPosition(t,Bt):Bt.fromBufferAttribute(r,t),Bt.applyMatrix4(e.matrixWorld),this.expandByPoint(Bt);else e.boundingBox===void 0?(n.boundingBox===null&&n.computeBoundingBox(),Vt.copy(n.boundingBox)):(e.boundingBox===null&&e.computeBoundingBox(),Vt.copy(e.boundingBox)),Vt.applyMatrix4(e.matrixWorld),this.union(Vt)}let r=e.children;for(let e=0,n=r.length;e<n;e++)this.expandByObject(r[e],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return!e.isEmpty()&&(this.clampPoint(e.center,Bt),Bt.distanceToSquared(e.center)<=e.radius*e.radius)}intersectsPlane(e){let t,n;return e.normal.x>0?(t=e.normal.x*this.min.x,n=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,n=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,n+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,n+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,n+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,n+=e.normal.z*this.min.z),t<=-e.constant&&n>=-e.constant}intersectsTriangle(e){if(this.isEmpty()||(this.getCenter(Jt),Yt.subVectors(this.max,Jt),Ht.subVectors(e.a,Jt),Ut.subVectors(e.b,Jt),Wt.subVectors(e.c,Jt),!$t(Qt,Ht,Ut,Wt,Yt)))return!1;Gt.subVectors(Ut,Ht),Kt.subVectors(Wt,Ut),qt.subVectors(Ht,Wt);let t=[0,-Gt.z,Gt.y,0,-Kt.z,Kt.y,0,-qt.z,qt.y,Gt.z,0,-Gt.x,Kt.z,0,-Kt.x,qt.z,0,-qt.x,-Gt.y,Gt.x,0,-Kt.y,Kt.x,0,-qt.y,qt.x,0];return $t(t,Ht,Ut,Wt,Yt)?(Xt.crossVectors(Gt,Kt),t=[Xt.x,Xt.y,Xt.z],$t(t,Ht,Ut,Wt,Yt)):!1}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,Bt).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(Bt).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()||(zt[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),zt[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),zt[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),zt[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),zt[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),zt[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),zt[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),zt[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(zt)),this}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(e){return this.min.fromArray(e.min),this.max.fromArray(e.max),this}},zt=[new U,new U,new U,new U,new U,new U,new U,new U],Bt=new U,Vt=new Rt,Ht=new U,Ut=new U,Wt=new U,Gt=new U,Kt=new U,qt=new U,Jt=new U,Yt=new U,Xt=new U,Zt=new U,Qt=[1,0,0,0,1,0,0,0,1];function $t(e,t,n,r,i){for(let a=0,o=e.length-3;a<=o;a+=3){Zt.fromArray(e,a);let o=i.x*Math.abs(Zt.x)+i.y*Math.abs(Zt.y)+i.z*Math.abs(Zt.z),s=t.dot(Zt),c=n.dot(Zt),l=r.dot(Zt);if(Math.max(-Math.max(s,c,l),Math.min(s,c,l))>o)return!1}return!0}var en=new U,tn=new H,nn=0,rn=class extends se{constructor(e,t,n=!1){if(super(),Array.isArray(e))throw TypeError(`THREE.BufferAttribute: array should be a Typed Array.`);this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:nn++}),this.name=``,this.array=e,this.itemSize=t,this.count=e===void 0?0:e.length/t,this.normalized=n,this.usage=35044,this.updateRanges=[],this.gpuType=u,this.version=0,this._normalizationScale=e===void 0?void 0:he(e)}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this._normalizationScale=e._normalizationScale,this}copyAt(e,t,n){e*=this.itemSize,n*=t.itemSize;for(let r=0,i=this.itemSize;r<i;r++)this.array[e+r]=t.array[n+r];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,n=this.count;t<n;t++)tn.fromBufferAttribute(this,t),tn.applyMatrix3(e),this.setXY(t,tn.x,tn.y);else if(this.itemSize===3)for(let t=0,n=this.count;t<n;t++)en.fromBufferAttribute(this,t),en.applyMatrix3(e),this.setXYZ(t,en.x,en.y,en.z);return this}applyMatrix4(e){for(let t=0,n=this.count;t<n;t++)en.fromBufferAttribute(this,t),en.applyMatrix4(e),this.setXYZ(t,en.x,en.y,en.z);return this}applyNormalMatrix(e){for(let t=0,n=this.count;t<n;t++)en.fromBufferAttribute(this,t),en.applyNormalMatrix(e),this.setXYZ(t,en.x,en.y,en.z);return this}transformDirection(e){for(let t=0,n=this.count;t<n;t++)en.fromBufferAttribute(this,t),en.transformDirection(e),this.setXYZ(t,en.x,en.y,en.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let n=this.array[e*this.itemSize+t];return this.normalized&&(n=this._denormalize(n)),n}setComponent(e,t,n){return this.normalized&&(n=this._normalize(n)),this.array[e*this.itemSize+t]=n,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=this._denormalize(t)),t}setX(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=this._denormalize(t)),t}setY(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=this._denormalize(t)),t}setZ(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=this._denormalize(t)),t}setW(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,n){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),n=this._normalize(n)),this.array[e+0]=t,this.array[e+1]=n,this}setXYZ(e,t,n,r){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),n=this._normalize(n),r=this._normalize(r)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=r,this}setXYZW(e,t,n,r,i){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),n=this._normalize(n),r=this._normalize(r),i=this._normalize(i)),this.array[e+0]=t,this.array[e+1]=n,this.array[e+2]=r,this.array[e+3]=i,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return e.name=this.name,e.usage=this.usage,e.gpuType=this.gpuType,e}dispose(){this.dispatchEvent({type:`dispose`})}_denormalize(e){let t=this._normalizationScale;return t===void 0?ge(e,this.array):Math.max(e/t,-1)}_normalize(e){let t=this._normalizationScale;return t===void 0?_e(e,this.array):Math.round(e*t)}},an=class extends rn{constructor(e,t,n){super(new Uint16Array(e),t,n)}},on=class extends rn{constructor(e,t,n){super(new Uint32Array(e),t,n)}},sn=class extends rn{constructor(e,t,n){super(new Float32Array(e),t,n)}},cn=new Rt,ln=new U,un=new U,dn=class{constructor(e=new U,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let n=this.center;t===void 0?cn.setFromPoints(e).getCenter(n):n.copy(t);let r=0;for(let t=0,i=e.length;t<i;t++)r=Math.max(r,n.distanceToSquared(e[t]));return this.radius=Math.sqrt(r),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return this.radius>=0&&e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){if(this.isEmpty()||e.isEmpty())return!1;let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let n=this.center.distanceToSquared(e);return t.copy(e),n>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius*=e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;ln.subVectors(e,this.center);let t=ln.lengthSq();if(t>this.radius*this.radius){let e=Math.sqrt(t),n=(e-this.radius)*.5;this.center.addScaledVector(ln,n/e),this.radius+=n}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(un.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(ln.copy(e.center).add(un)),this.expandByPoint(ln.copy(e.center).sub(un))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(e){return this.radius=e.radius,this.center.fromArray(e.center),this}},fn=0,pn=new ze,mn=new pt,hn=new U,gn=new Rt,_n=new Rt,vn=new U,yn=new U,bn=new U,xn=class e extends se{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:fn++}),this.uuid=de(),this.name=``,this.type=`BufferGeometry`,this.index=null,this.indirect=null,this.indirectOffset=0,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={},this._transformed=!1}getIndex(){return this.index}setIndex(e){return this.index=Array.isArray(e)?new(te(e)?on:an)(e,1):e,this}setIndirect(e,t=0){return this.indirect=e,this.indirectOffset=t,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,n=0){this.groups.push({start:e,count:t,materialIndex:n})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let n=this.attributes.normal;if(n!==void 0){let t=new W().getNormalMatrix(e);n.applyNormalMatrix(t),n.needsUpdate=!0}let r=this.attributes.tangent;return r!==void 0&&(r.transformDirection(e),r.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this._transformed=!0,this}applyQuaternion(e){return pn.makeRotationFromQuaternion(e),this.applyMatrix4(pn),this}rotateX(e){return pn.makeRotationX(e),this.applyMatrix4(pn),this}rotateY(e){return pn.makeRotationY(e),this.applyMatrix4(pn),this}rotateZ(e){return pn.makeRotationZ(e),this.applyMatrix4(pn),this}translate(e,t,n){return pn.makeTranslation(e,t,n),this.applyMatrix4(pn),this}scale(e,t,n){return pn.makeScale(e,t,n),this.applyMatrix4(pn),this}lookAt(e){return mn.lookAt(e),mn.updateMatrix(),this.applyMatrix4(mn.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(hn).negate(),this.translate(hn.x,hn.y,hn.z),this}setFromPoints(e){let t=this.getAttribute(`position`);if(t===void 0){let t=[];for(let n=0,r=e.length;n<r;n++){let r=e[n];t.push(r.x,r.y,r.z||0)}this.setAttribute(`position`,new sn(t,3))}else{let n=Math.min(e.length,t.count);for(let r=0;r<n;r++){let n=e[r];t.setXYZ(r,n.x,n.y,n.z||0)}e.length>t.count&&R(`BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry.`),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Rt);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute)z(`BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.`,this),this.boundingBox.set(new U(-1/0,-1/0,-1/0),new U(1/0,1/0,1/0));else{if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let e=0,n=t.length;e<n;e++){let n=t[e];gn.setFromBufferAttribute(n),this.morphTargetsRelative?(yn.addVectors(this.boundingBox.min,gn.min),bn.addVectors(this.boundingBox.max,gn.max),this.boundingBox.expandByPoint(yn),this.boundingBox.expandByPoint(bn)):(this.boundingBox.expandByPoint(gn.min),this.boundingBox.expandByPoint(gn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&z(`BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.`,this)}}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new dn);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute)z(`BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.`,this),this.boundingSphere.set(new U,1/0);else if(e){let n=this.boundingSphere.center;if(gn.setFromBufferAttribute(e),t)for(let e=0,n=t.length;e<n;e++){let n=t[e];_n.setFromBufferAttribute(n),this.morphTargetsRelative?(yn.addVectors(gn.min,_n.min),bn.addVectors(gn.max,_n.max),gn.expandByPoint(yn),gn.expandByPoint(bn)):(gn.expandByPoint(_n.min),gn.expandByPoint(_n.max))}gn.getCenter(n);let r=0;for(let t=0,i=e.count;t<i;t++)vn.fromBufferAttribute(e,t),r=Math.max(r,n.distanceToSquared(vn));if(t)for(let i=0,a=t.length;i<a;i++){let a=t[i],o=this.morphTargetsRelative;for(let t=0,i=a.count;t<i;t++)vn.fromBufferAttribute(a,t),o&&(hn.fromBufferAttribute(e,t),vn.add(hn)),r=Math.max(r,n.distanceToSquared(vn))}this.boundingSphere.radius=Math.sqrt(r),isNaN(this.boundingSphere.radius)&&z(`BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.`,this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){z(`BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)`);return}let n=t.position,r=t.normal,i=t.uv,a=this.getAttribute(`tangent`);(a===void 0||a.count!==n.count)&&(a=new rn(new Float32Array(4*n.count),4),this.setAttribute(`tangent`,a));let o=[],s=[],c=new Uint8Array(n.count);for(let e=0;e<n.count;e++)o[e]=new U,s[e]=new U;let l=new U,u=new U,d=new U,f=new H,p=new H,m=new H,h=new U,g=new U;function _(e,t,r){c[e]=c[t]=c[r]=1,l.fromBufferAttribute(n,e),u.fromBufferAttribute(n,t),d.fromBufferAttribute(n,r),f.fromBufferAttribute(i,e),p.fromBufferAttribute(i,t),m.fromBufferAttribute(i,r),u.sub(l),d.sub(l),p.sub(f),m.sub(f);let a=1/(p.x*m.y-m.x*p.y);isFinite(a)&&(h.copy(u).multiplyScalar(m.y).addScaledVector(d,-p.y).multiplyScalar(a),g.copy(d).multiplyScalar(p.x).addScaledVector(u,-m.x).multiplyScalar(a),o[e].add(h),o[t].add(h),o[r].add(h),s[e].add(g),s[t].add(g),s[r].add(g))}let v=this.groups;v.length===0&&(v=[{start:0,count:e.count}]);for(let t=0,n=v.length;t<n;++t){let n=v[t],r=n.start,i=n.count;for(let t=r,n=Math.min(e.count,r+i);t<n;t+=3)_(e.getX(t+0),e.getX(t+1),e.getX(t+2))}let y=new U,b=new U,x=new U,S=new U;function C(e){x.fromBufferAttribute(r,e),S.copy(x);let t=o[e];y.copy(t),y.sub(x.multiplyScalar(x.dot(t))).normalize(),y.lengthSq()===0&&(Math.abs(S.x)<.9?y.set(1,0,0):y.set(0,1,0),y.crossVectors(S,y).normalize()),b.crossVectors(S,t);let n=b.dot(s[e])<0?-1:1;a.setXYZW(e,y.x,y.y,y.z,n)}for(let e=0,t=n.count;e<t;++e)c[e]&&C(e);this._transformed=!0}computeVertexNormals(){let e=this.index,t=this.getAttribute(`position`);if(t!==void 0){let n=this.getAttribute(`normal`);if(n===void 0||n.count!==t.count)n=new rn(new Float32Array(t.count*3),3),this.setAttribute(`normal`,n);else for(let e=0,t=n.count;e<t;e++)n.setXYZ(e,0,0,0);let r=new U,i=new U,a=new U,o=new U,s=new U,c=new U,l=new U,u=new U;if(e)for(let d=0,f=e.count;d<f;d+=3){let f=e.getX(d+0),p=e.getX(d+1),m=e.getX(d+2);r.fromBufferAttribute(t,f),i.fromBufferAttribute(t,p),a.fromBufferAttribute(t,m),l.subVectors(a,i),u.subVectors(r,i),l.cross(u),o.fromBufferAttribute(n,f),s.fromBufferAttribute(n,p),c.fromBufferAttribute(n,m),o.add(l),s.add(l),c.add(l),n.setXYZ(f,o.x,o.y,o.z),n.setXYZ(p,s.x,s.y,s.z),n.setXYZ(m,c.x,c.y,c.z)}else for(let e=0,o=t.count;e<o;e+=3)r.fromBufferAttribute(t,e+0),i.fromBufferAttribute(t,e+1),a.fromBufferAttribute(t,e+2),l.subVectors(a,i),u.subVectors(r,i),l.cross(u),n.setXYZ(e+0,l.x,l.y,l.z),n.setXYZ(e+1,l.x,l.y,l.z),n.setXYZ(e+2,l.x,l.y,l.z);this.normalizeNormals(),n.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,n=e.count;t<n;t++)vn.fromBufferAttribute(e,t),vn.normalize(),e.setXYZ(t,vn.x,vn.y,vn.z)}toNonIndexed(){function t(e,t){let n=e.array,r=e.itemSize,i=e.normalized,a=new n.constructor(t.length*r),o=0,s=0;for(let i=0,c=t.length;i<c;i++){o=e.isInterleavedBufferAttribute?t[i]*e.data.stride+e.offset:t[i]*r;for(let e=0;e<r;e++)a[s++]=n[o++]}return new rn(a,r,i)}if(this.index===null)return R(`BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed.`),this;let n=new e,r=this.index.array,i=this.attributes;for(let e in i){let a=i[e],o=t(a,r);n.setAttribute(e,o)}let a=this.morphAttributes;for(let e in a){let i=[],o=a[e];for(let e=0,n=o.length;e<n;e++){let n=o[e],a=t(n,r);i.push(a)}n.morphAttributes[e]=i}n.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let e=0,t=o.length;e<t;e++){let t=o[e];n.addGroup(t.start,t.count,t.materialIndex)}return n}toJSON(){let e={metadata:{version:4.7,type:`BufferGeometry`,generator:`BufferGeometry.toJSON`}};if(e.uuid=this.uuid,e.type=this.parameters!==void 0&&this._transformed===!0?`BufferGeometry`:this.type,e.name=this.name,Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0&&this._transformed!==!0){let t=this.parameters;for(let n in t)t[n]!==void 0&&(e[n]=t[n]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let n=this.attributes;for(let t in n){let r=n[t];e.data.attributes[t]=r.toJSON(e.data)}let r={},i=!1;for(let t in this.morphAttributes){let n=this.morphAttributes[t],a=[];for(let t=0,r=n.length;t<r;t++){let r=n[t];a.push(r.toJSON(e.data))}a.length>0&&(r[t]=a,i=!0)}i&&(e.data.morphAttributes=r,e.data.morphTargetsRelative=this.morphTargetsRelative);let a=this.groups;a.length>0&&(e.data.groups=JSON.parse(JSON.stringify(a)));let o=this.boundingSphere;return o!==null&&(e.data.boundingSphere=o.toJSON()),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let n=e.index;n!==null&&this.setIndex(n.clone());let r=e.attributes;for(let e in r){let n=r[e];this.setAttribute(e,n.clone(t))}let i=e.morphAttributes;for(let e in i){let n=[],r=i[e];for(let e=0,i=r.length;e<i;e++)n.push(r[e].clone(t));this.morphAttributes[e]=n}this.morphTargetsRelative=e.morphTargetsRelative;let a=e.groups;for(let e=0,t=a.length;e<t;e++){let t=a[e];this.addGroup(t.start,t.count,t.materialIndex)}let o=e.boundingBox;o!==null&&(this.boundingBox=o.clone());let s=e.boundingSphere;return s!==null&&(this.boundingSphere=s.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this._transformed=e._transformed,this}dispose(){this.dispatchEvent({type:`dispose`})}},Sn=new U,Cn=new U,wn=new W,Tn=class{constructor(e=new U(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,n,r){return this.normal.set(e,t,n),this.constant=r,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,n){let r=Sn.subVectors(n,t).cross(Cn.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(r,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t,n=!0){let r=e.delta(Sn),i=this.normal.dot(r);if(i===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let a=-(e.start.dot(this.normal)+this.constant)/i;return n===!0&&(a<0||a>1)?null:t.copy(e.start).addScaledVector(r,a)}intersectsLine(e){let t=this.distanceToPoint(e.start),n=this.distanceToPoint(e.end);return t<0&&n>0||n<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let n=t||wn.getNormalMatrix(e),r=this.coplanarPoint(Sn).applyMatrix4(e),i=this.normal.applyMatrix3(n).normalize();return this.constant=-r.dot(i),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}toJSON(){return{normal:this.normal.toArray(),constant:this.constant}}fromJSON(e){return this.normal.fromArray(e.normal),this.constant=e.constant,this}},En=0,Dn=class extends se{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:En++}),this.uuid=de(),this.name=``,this.type=`Material`,this.blending=1,this.side=0,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=204,this.blendDst=205,this.blendEquation=100,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new J(0,0,0),this.blendAlpha=0,this.depthFunc=3,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=519,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=N,this.stencilZFail=N,this.stencilZPass=N,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let n=e[t];if(n===void 0){R(`Material: parameter '${t}' has value of undefined.`);continue}let r=this[t];r===void 0?R(`Material: '${t}' is not a property of THREE.${this.type}.`):r&&r.isColor?r.set(n):r&&r.isVector2&&n&&n.isVector2||r&&r.isEuler&&n&&n.isEuler||r&&r.isVector3&&n&&n.isVector3?r.copy(n):this[t]=n}}toJSON(e){let t=e===void 0||typeof e==`string`;t&&(e={textures:{},images:{}});let n={metadata:{version:4.7,type:`Material`,generator:`Material.toJSON`}};n.uuid=this.uuid,n.type=this.type,n.blending=this.blending,n.side=this.side,n.shadowSide=this.shadowSide,n.vertexColors=this.vertexColors,n.opacity=this.opacity,n.transparent=this.transparent,n.blendSrc=this.blendSrc,n.blendDst=this.blendDst,n.blendEquation=this.blendEquation,n.blendSrcAlpha=this.blendSrcAlpha,n.blendDstAlpha=this.blendDstAlpha,n.blendEquationAlpha=this.blendEquationAlpha,n.blendColor=this.blendColor.getHex(),n.blendAlpha=this.blendAlpha,n.depthFunc=this.depthFunc,n.depthTest=this.depthTest,n.depthWrite=this.depthWrite,n.colorWrite=this.colorWrite,n.clipIntersection=this.clipIntersection,n.clipShadows=this.clipShadows,n.stencilWriteMask=this.stencilWriteMask,n.stencilFunc=this.stencilFunc,n.stencilRef=this.stencilRef,n.stencilFuncMask=this.stencilFuncMask,n.stencilFail=this.stencilFail,n.stencilZFail=this.stencilZFail,n.stencilZPass=this.stencilZPass,n.stencilWrite=this.stencilWrite,n.polygonOffset=this.polygonOffset,n.polygonOffsetFactor=this.polygonOffsetFactor,n.polygonOffsetUnits=this.polygonOffsetUnits,n.dithering=this.dithering,n.alphaTest=this.alphaTest,n.alphaHash=this.alphaHash,n.alphaToCoverage=this.alphaToCoverage,n.premultipliedAlpha=this.premultipliedAlpha,n.forceSinglePass=this.forceSinglePass,n.allowOverride=this.allowOverride,n.visible=this.visible,n.toneMapped=this.toneMapped,n.name=this.name,this.color&&this.color.isColor&&(n.color=this.color.getHex()),this.roughness!==void 0&&(n.roughness=this.roughness),this.metalness!==void 0&&(n.metalness=this.metalness),this.sheen!==void 0&&(n.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(n.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(n.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(n.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&(n.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(n.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(n.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(n.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(n.shininess=this.shininess),this.clearcoat!==void 0&&(n.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(n.clearcoatRoughness=this.clearcoatRoughness),this.diffuseRoughness!==void 0&&(n.diffuseRoughness=this.diffuseRoughness),this.diffuseRoughnessMap&&this.diffuseRoughnessMap.isTexture&&(n.diffuseRoughnessMap=this.diffuseRoughnessMap.toJSON(e).uuid),this.clearcoatMap&&this.clearcoatMap.isTexture&&(n.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(n.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(n.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,n.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.sheenColorMap&&this.sheenColorMap.isTexture&&(n.sheenColorMap=this.sheenColorMap.toJSON(e).uuid),this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture&&(n.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(e).uuid),this.dispersion!==void 0&&(n.dispersion=this.dispersion),this.retroreflectivity!==void 0&&(n.retroreflectivity=this.retroreflectivity),this.iridescence!==void 0&&(n.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(n.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessMinimum!==void 0&&(n.iridescenceThicknessMinimum=this.iridescenceThicknessMinimum),this.iridescenceThicknessMaximum!==void 0&&(n.iridescenceThicknessMaximum=this.iridescenceThicknessMaximum),this.iridescenceMap&&this.iridescenceMap.isTexture&&(n.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(n.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(n.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(n.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(n.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(n.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(n.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(n.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(n.lightMap=this.lightMap.toJSON(e).uuid,n.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(n.aoMap=this.aoMap.toJSON(e).uuid,n.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(n.bumpMap=this.bumpMap.toJSON(e).uuid,n.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(n.normalMap=this.normalMap.toJSON(e).uuid,n.normalMapType=this.normalMapType,n.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(n.displacementMap=this.displacementMap.toJSON(e).uuid,n.displacementScale=this.displacementScale,n.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(n.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(n.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(n.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(n.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(n.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(n.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(n.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(n.combine=this.combine)),this.envMapRotation!==void 0&&(n.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(n.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(n.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(n.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(n.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(n.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(n.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(n.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(n.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&(n.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(n.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(n.size=this.size),this.sizeAttenuation!==void 0&&(n.sizeAttenuation=this.sizeAttenuation),Array.isArray(this.clippingPlanes)&&this.clippingPlanes.length>0&&(n.clippingPlanes=this.clippingPlanes.map(e=>e.toJSON())),this.rotation!==void 0&&(n.rotation=this.rotation),this.depthPacking!==void 0&&(n.depthPacking=this.depthPacking),this.linewidth!==void 0&&(n.linewidth=this.linewidth),this.linecap!==void 0&&(n.linecap=this.linecap),this.linejoin!==void 0&&(n.linejoin=this.linejoin),this.dashSize!==void 0&&(n.dashSize=this.dashSize),this.gapSize!==void 0&&(n.gapSize=this.gapSize),this.scale!==void 0&&(n.scale=this.scale),this.wireframe!==void 0&&(n.wireframe=this.wireframe),this.wireframeLinewidth!==void 0&&(n.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!==void 0&&(n.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!==void 0&&(n.wireframeLinejoin=this.wireframeLinejoin),this.flatShading!==void 0&&(n.flatShading=this.flatShading),this.fog!==void 0&&(n.fog=this.fog),Object.keys(this.userData).length>0&&(n.userData=this.userData);function r(e){let t=[];for(let n in e){let r=e[n];delete r.metadata,t.push(r)}return t}if(t){let t=r(e.textures),i=r(e.images);t.length>0&&(n.textures=t),i.length>0&&(n.images=i)}return n}fromJSON(e,t){if(e.uuid!==void 0&&(this.uuid=e.uuid),e.name!==void 0&&(this.name=e.name),e.color!==void 0&&this.color!==void 0&&this.color.setHex(e.color),e.roughness!==void 0&&(this.roughness=e.roughness),e.metalness!==void 0&&(this.metalness=e.metalness),e.sheen!==void 0&&(this.sheen=e.sheen),e.sheenColor!==void 0&&(this.sheenColor=new J().setHex(e.sheenColor)),e.sheenRoughness!==void 0&&(this.sheenRoughness=e.sheenRoughness),e.emissive!==void 0&&this.emissive!==void 0&&this.emissive.setHex(e.emissive),e.specular!==void 0&&this.specular!==void 0&&this.specular.setHex(e.specular),e.specularIntensity!==void 0&&(this.specularIntensity=e.specularIntensity),e.specularColor!==void 0&&this.specularColor!==void 0&&this.specularColor.setHex(e.specularColor),e.shininess!==void 0&&(this.shininess=e.shininess),e.clearcoat!==void 0&&(this.clearcoat=e.clearcoat),e.clearcoatRoughness!==void 0&&(this.clearcoatRoughness=e.clearcoatRoughness),e.diffuseRoughness!==void 0&&(this.diffuseRoughness=e.diffuseRoughness),e.dispersion!==void 0&&(this.dispersion=e.dispersion),e.retroreflectivity!==void 0&&(this.retroreflectivity=e.retroreflectivity),e.iridescence!==void 0&&(this.iridescence=e.iridescence),e.iridescenceIOR!==void 0&&(this.iridescenceIOR=e.iridescenceIOR),e.iridescenceThicknessMinimum!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessMinimum),e.iridescenceThicknessMaximum!==void 0&&(this.iridescenceThicknessMaximum=e.iridescenceThicknessMaximum),e.iridescenceThicknessRange!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessRange[0],this.iridescenceThicknessMaximum=e.iridescenceThicknessRange[1]),e.transmission!==void 0&&(this.transmission=e.transmission),e.thickness!==void 0&&(this.thickness=e.thickness),e.attenuationDistance!==void 0&&(this.attenuationDistance=e.attenuationDistance===null?1/0:e.attenuationDistance),e.attenuationColor!==void 0&&this.attenuationColor!==void 0&&this.attenuationColor.setHex(e.attenuationColor),e.anisotropy!==void 0&&(this.anisotropy=e.anisotropy),e.anisotropyRotation!==void 0&&(this.anisotropyRotation=e.anisotropyRotation),e.fog!==void 0&&(this.fog=e.fog),e.flatShading!==void 0&&(this.flatShading=e.flatShading),e.blending!==void 0&&(this.blending=e.blending),e.combine!==void 0&&(this.combine=e.combine),e.side!==void 0&&(this.side=e.side),e.shadowSide!==void 0&&(this.shadowSide=e.shadowSide),e.opacity!==void 0&&(this.opacity=e.opacity),e.transparent!==void 0&&(this.transparent=e.transparent),e.alphaTest!==void 0&&(this.alphaTest=e.alphaTest),e.alphaHash!==void 0&&(this.alphaHash=e.alphaHash),e.depthFunc!==void 0&&(this.depthFunc=e.depthFunc),e.depthTest!==void 0&&(this.depthTest=e.depthTest),e.depthWrite!==void 0&&(this.depthWrite=e.depthWrite),e.colorWrite!==void 0&&(this.colorWrite=e.colorWrite),e.clippingPlanes!==void 0&&(this.clippingPlanes=e.clippingPlanes.map(e=>new Tn().fromJSON(e))),e.clipIntersection!==void 0&&(this.clipIntersection=e.clipIntersection),e.clipShadows!==void 0&&(this.clipShadows=e.clipShadows),e.depthPacking!==void 0&&(this.depthPacking=e.depthPacking),e.blendSrc!==void 0&&(this.blendSrc=e.blendSrc),e.blendDst!==void 0&&(this.blendDst=e.blendDst),e.blendEquation!==void 0&&(this.blendEquation=e.blendEquation),e.blendSrcAlpha!==void 0&&(this.blendSrcAlpha=e.blendSrcAlpha),e.blendDstAlpha!==void 0&&(this.blendDstAlpha=e.blendDstAlpha),e.blendEquationAlpha!==void 0&&(this.blendEquationAlpha=e.blendEquationAlpha),e.blendColor!==void 0&&this.blendColor!==void 0&&this.blendColor.setHex(e.blendColor),e.blendAlpha!==void 0&&(this.blendAlpha=e.blendAlpha),e.stencilWriteMask!==void 0&&(this.stencilWriteMask=e.stencilWriteMask),e.stencilFunc!==void 0&&(this.stencilFunc=e.stencilFunc),e.stencilRef!==void 0&&(this.stencilRef=e.stencilRef),e.stencilFuncMask!==void 0&&(this.stencilFuncMask=e.stencilFuncMask),e.stencilFail!==void 0&&(this.stencilFail=e.stencilFail),e.stencilZFail!==void 0&&(this.stencilZFail=e.stencilZFail),e.stencilZPass!==void 0&&(this.stencilZPass=e.stencilZPass),e.stencilWrite!==void 0&&(this.stencilWrite=e.stencilWrite),e.wireframe!==void 0&&(this.wireframe=e.wireframe),e.wireframeLinewidth!==void 0&&(this.wireframeLinewidth=e.wireframeLinewidth),e.wireframeLinecap!==void 0&&(this.wireframeLinecap=e.wireframeLinecap),e.wireframeLinejoin!==void 0&&(this.wireframeLinejoin=e.wireframeLinejoin),e.rotation!==void 0&&(this.rotation=e.rotation),e.linewidth!==void 0&&(this.linewidth=e.linewidth),e.linecap!==void 0&&(this.linecap=e.linecap),e.linejoin!==void 0&&(this.linejoin=e.linejoin),e.dashSize!==void 0&&(this.dashSize=e.dashSize),e.gapSize!==void 0&&(this.gapSize=e.gapSize),e.scale!==void 0&&(this.scale=e.scale),e.polygonOffset!==void 0&&(this.polygonOffset=e.polygonOffset),e.polygonOffsetFactor!==void 0&&(this.polygonOffsetFactor=e.polygonOffsetFactor),e.polygonOffsetUnits!==void 0&&(this.polygonOffsetUnits=e.polygonOffsetUnits),e.dithering!==void 0&&(this.dithering=e.dithering),e.alphaToCoverage!==void 0&&(this.alphaToCoverage=e.alphaToCoverage),e.premultipliedAlpha!==void 0&&(this.premultipliedAlpha=e.premultipliedAlpha),e.forceSinglePass!==void 0&&(this.forceSinglePass=e.forceSinglePass),e.allowOverride!==void 0&&(this.allowOverride=e.allowOverride),e.visible!==void 0&&(this.visible=e.visible),e.toneMapped!==void 0&&(this.toneMapped=e.toneMapped),e.userData!==void 0&&(this.userData=e.userData),e.vertexColors!==void 0&&(this.vertexColors=typeof e.vertexColors==`number`?e.vertexColors>0:e.vertexColors),e.size!==void 0&&(this.size=e.size),e.sizeAttenuation!==void 0&&(this.sizeAttenuation=e.sizeAttenuation),e.map!==void 0&&(this.map=t[e.map]||null),e.matcap!==void 0&&(this.matcap=t[e.matcap]||null),e.alphaMap!==void 0&&(this.alphaMap=t[e.alphaMap]||null),e.bumpMap!==void 0&&(this.bumpMap=t[e.bumpMap]||null),e.bumpScale!==void 0&&(this.bumpScale=e.bumpScale),e.normalMap!==void 0&&(this.normalMap=t[e.normalMap]||null),e.normalMapType!==void 0&&(this.normalMapType=e.normalMapType),e.normalScale!==void 0){let t=e.normalScale;Array.isArray(t)===!1&&(t=[t,t]),this.normalScale=new H().fromArray(t)}return e.displacementMap!==void 0&&(this.displacementMap=t[e.displacementMap]||null),e.displacementScale!==void 0&&(this.displacementScale=e.displacementScale),e.displacementBias!==void 0&&(this.displacementBias=e.displacementBias),e.roughnessMap!==void 0&&(this.roughnessMap=t[e.roughnessMap]||null),e.metalnessMap!==void 0&&(this.metalnessMap=t[e.metalnessMap]||null),e.emissiveMap!==void 0&&(this.emissiveMap=t[e.emissiveMap]||null),e.emissiveIntensity!==void 0&&(this.emissiveIntensity=e.emissiveIntensity),e.specularMap!==void 0&&(this.specularMap=t[e.specularMap]||null),e.specularIntensityMap!==void 0&&(this.specularIntensityMap=t[e.specularIntensityMap]||null),e.specularColorMap!==void 0&&(this.specularColorMap=t[e.specularColorMap]||null),e.envMap!==void 0&&(this.envMap=t[e.envMap]||null),e.envMapRotation!==void 0&&this.envMapRotation.fromArray(e.envMapRotation),e.envMapIntensity!==void 0&&(this.envMapIntensity=e.envMapIntensity),e.reflectivity!==void 0&&(this.reflectivity=e.reflectivity),e.refractionRatio!==void 0&&(this.refractionRatio=e.refractionRatio),e.lightMap!==void 0&&(this.lightMap=t[e.lightMap]||null),e.lightMapIntensity!==void 0&&(this.lightMapIntensity=e.lightMapIntensity),e.aoMap!==void 0&&(this.aoMap=t[e.aoMap]||null),e.aoMapIntensity!==void 0&&(this.aoMapIntensity=e.aoMapIntensity),e.gradientMap!==void 0&&(this.gradientMap=t[e.gradientMap]||null),e.clearcoatMap!==void 0&&(this.clearcoatMap=t[e.clearcoatMap]||null),e.clearcoatRoughnessMap!==void 0&&(this.clearcoatRoughnessMap=t[e.clearcoatRoughnessMap]||null),e.clearcoatNormalMap!==void 0&&(this.clearcoatNormalMap=t[e.clearcoatNormalMap]||null),e.clearcoatNormalScale!==void 0&&(this.clearcoatNormalScale=new H().fromArray(e.clearcoatNormalScale)),e.diffuseRoughnessMap!==void 0&&(this.diffuseRoughnessMap=t[e.diffuseRoughnessMap]||null),e.iridescenceMap!==void 0&&(this.iridescenceMap=t[e.iridescenceMap]||null),e.iridescenceThicknessMap!==void 0&&(this.iridescenceThicknessMap=t[e.iridescenceThicknessMap]||null),e.transmissionMap!==void 0&&(this.transmissionMap=t[e.transmissionMap]||null),e.thicknessMap!==void 0&&(this.thicknessMap=t[e.thicknessMap]||null),e.anisotropyMap!==void 0&&(this.anisotropyMap=t[e.anisotropyMap]||null),e.sheenColorMap!==void 0&&(this.sheenColorMap=t[e.sheenColorMap]||null),e.sheenRoughnessMap!==void 0&&(this.sheenRoughnessMap=t[e.sheenRoughnessMap]||null),this}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,n=null;if(t!==null){let e=t.length;n=Array(e);for(let r=0;r!==e;++r)n[r]=t[r].clone()}return this.clippingPlanes=n,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.allowOverride=e.allowOverride,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:`dispose`})}set needsUpdate(e){e===!0&&this.version++}},On=new U,kn=new U,An=new U,jn=new U,Mn=class{constructor(e=new U,t=new U(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,On)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let n=t.dot(this.direction);return n<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,n)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=On.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(On.copy(this.origin).addScaledVector(this.direction,t),On.distanceToSquared(e))}distanceSqToSegment(e,t,n,r){kn.copy(e).add(t).multiplyScalar(.5),An.copy(t).sub(e).normalize(),jn.copy(this.origin).sub(kn);let i=e.distanceTo(t)*.5,a=-this.direction.dot(An),o=jn.dot(this.direction),s=-jn.dot(An),c=jn.lengthSq(),l=Math.abs(1-a*a),u,d,f,p;if(l>0){if(u=a*s-o,d=a*o-s,p=i*l,u>=0){if(d>=-p){if(d<=p){let e=1/l;u*=e,d*=e,f=u*(u+a*d+2*o)+d*(a*u+d+2*s)+c}else d=i,u=Math.max(0,-(a*d+o)),f=-u*u+d*(d+2*s)+c}else d=-i,u=Math.max(0,-(a*d+o)),f=-u*u+d*(d+2*s)+c}else d<=-p?(u=Math.max(0,-(-a*i+o)),d=u>0?-i:Math.min(Math.max(-i,-s),i),f=-u*u+d*(d+2*s)+c):d<=p?(u=0,d=Math.min(Math.max(-i,-s),i),f=d*(d+2*s)+c):(u=Math.max(0,-(a*i+o)),d=u>0?i:Math.min(Math.max(-i,-s),i),f=-u*u+d*(d+2*s)+c)}else d=a>0?-i:i,u=Math.max(0,-(a*d+o)),f=-u*u+d*(d+2*s)+c;return n&&n.copy(this.origin).addScaledVector(this.direction,u),r&&r.copy(kn).addScaledVector(An,d),f}intersectSphere(e,t){if(e.radius<0)return null;On.subVectors(e.center,this.origin);let n=On.dot(this.direction),r=On.dot(On)-n*n,i=e.radius*e.radius;if(r>i)return null;let a=Math.sqrt(i-r),o=n-a,s=n+a;return s<0?null:o<0?this.at(s,t):this.at(o,t)}intersectsSphere(e){return e.radius<0?!1:this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let n=-(this.origin.dot(e.normal)+e.constant)/t;return n>=0?n:null}intersectPlane(e,t){let n=this.distanceToPlane(e);return n===null?null:this.at(n,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let n,r,i,a,o,s,c=1/this.direction.x,l=1/this.direction.y,u=1/this.direction.z,d=this.origin;return c>=0?(n=(e.min.x-d.x)*c,r=(e.max.x-d.x)*c):(n=(e.max.x-d.x)*c,r=(e.min.x-d.x)*c),l>=0?(i=(e.min.y-d.y)*l,a=(e.max.y-d.y)*l):(i=(e.max.y-d.y)*l,a=(e.min.y-d.y)*l),n>a||i>r||((i>n||isNaN(n))&&(n=i),(a<r||isNaN(r))&&(r=a),u>=0?(o=(e.min.z-d.z)*u,s=(e.max.z-d.z)*u):(o=(e.max.z-d.z)*u,s=(e.min.z-d.z)*u),n>s||o>r)||((o>n||n!==n)&&(n=o),(s<r||r!==r)&&(r=s),r<0)?null:this.at(n>=0?n:r,t)}intersectsBox(e){return this.intersectBox(e,On)!==null}intersectTriangle(e,t,n,r,i){let a=this.origin,o=this.direction,s=o.x,c=o.y,l=o.z,u=e.x-a.x,d=e.y-a.y,f=e.z-a.z,p=t.x-a.x,m=t.y-a.y,h=t.z-a.z,g=n.x-a.x,_=n.y-a.y,v=n.z-a.z,y=Math.abs(s),b=Math.abs(c),x=Math.abs(l),S,C,w,T,E,D,O,k,A,ee,j,M;if(y>=b&&y>=x?(w=s,D=u,A=p,M=g,s>=0?(S=c,C=l,T=d,E=f,O=m,k=h,ee=_,j=v):(S=l,C=c,T=f,E=d,O=h,k=m,ee=v,j=_)):b>=x?(w=c,D=d,A=m,M=_,c>=0?(S=l,C=s,T=f,E=u,O=h,k=p,ee=v,j=g):(S=s,C=l,T=u,E=f,O=p,k=h,ee=g,j=v)):(w=l,D=f,A=h,M=v,l>=0?(S=s,C=c,T=u,E=d,O=p,k=m,ee=g,j=_):(S=c,C=s,T=d,E=u,O=m,k=p,ee=_,j=g)),w===0)return null;let N=S/w,P=C/w,te=1/w,F=T-N*D,I=E-P*D,ne=O-N*A,re=k-P*A,ie=ee-N*M,L=j-P*M,R=ie*re-L*ne,z=F*L-I*ie,B=ne*I-re*F;if(r){if(R<0||z<0||B<0)return null}else if((R<0||z<0||B<0)&&(R>0||z>0||B>0))return null;let ae=R+z+B;if(ae===0)return null;let oe=te*(R*D+z*A+B*M);return(ae>0?oe<0:oe>0)?null:this.at(oe/ae,i)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},Nn=class extends Dn{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type=`MeshBasicMaterial`,this.color=new J(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Je,this.combine=0,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap=`round`,this.wireframeLinejoin=`round`,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}},Pn=new ze,Fn=new Mn,In=new dn,Ln=new U,Rn=new U,zn=new U,Bn=new U,Vn=new U,Hn=new U,Un=new U,Wn=new H,Gn=new H,Kn=new H,qn=new Fe,Jn=new Fe,Yn=new U,Xn=new U,Zn=class extends pt{constructor(e=new xn,t=new Nn){super(),this.isMesh=!0,this.type=`Mesh`,this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.morphTargetInfluences=e.morphTargetInfluences===void 0?void 0:e.morphTargetInfluences.slice(),this.morphTargetDictionary=e.morphTargetDictionary===void 0?void 0:Object.assign({},e.morphTargetDictionary),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this.count=e.count,this}updateMorphTargets(){let e=this.geometry.morphAttributes,t=Object.keys(e);if(t.length>0){let n=e[t[0]];if(n!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let e=0,t=n.length;e<t;e++){let t=n[e].name||String(e);this.morphTargetInfluences.push(0),this.morphTargetDictionary[t]=e}}}}getVertexPosition(e,t){return this.getVertexAttribute(`position`,e,t)}getVertexAttribute(e,t,n){let r=this.geometry,i=r.attributes[e],a=r.morphAttributes[e],o=r.morphTargetsRelative;n.fromBufferAttribute(i,t);let s=this.morphTargetInfluences;if(a&&s){Jn.setScalar(0);for(let e=0,r=a.length;e<r;e++){let r=s[e];r!==0&&(qn.fromBufferAttribute(a[e],t),o?Jn.addScaledVector(qn,r):Jn.addScaledVector(qn.sub(n),r))}n.add(Jn)}return n}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,r=this.material,i=this.matrixWorld;r!==void 0&&(n.boundingSphere===null&&n.computeBoundingSphere(),In.copy(n.boundingSphere),In.applyMatrix4(i),Fn.copy(e.ray).recast(e.near),In.containsPoint(Fn.origin)===!1&&(Fn.intersectSphere(In,Ln)===null||Fn.origin.distanceToSquared(Ln)>(e.far-e.near)**2)||(Pn.copy(i).invert(),Fn.copy(e.ray).applyMatrix4(Pn),(n.boundingBox===null||Fn.intersectsBox(n.boundingBox)!==!1)&&this._computeIntersections(e,t,Fn)))}_computeIntersections(e,t,n){let r,i=this.geometry,a=this.material,o=i.index,s=i.attributes.position,c=i.attributes.uv,l=i.attributes.uv1,u=i.attributes.normal,d=i.groups,f=i.drawRange;if(o!==null){if(Array.isArray(a))for(let i=0,s=d.length;i<s;i++){let s=d[i],p=a[s.materialIndex],m=Math.max(s.start,f.start),h=Math.min(o.count,Math.min(s.start+s.count,f.start+f.count));for(let i=m,a=h;i<a;i+=3){let a=o.getX(i),d=o.getX(i+1),f=o.getX(i+2);r=$n(this,p,e,n,c,l,u,a,d,f),r&&(r.faceIndex=Math.floor(i/3),r.face.materialIndex=s.materialIndex,t.push(r))}}else{let i=Math.max(0,f.start),s=Math.min(o.count,f.start+f.count);for(let d=i,f=s;d<f;d+=3){let i=o.getX(d),s=o.getX(d+1),f=o.getX(d+2);r=$n(this,a,e,n,c,l,u,i,s,f),r&&(r.faceIndex=Math.floor(d/3),t.push(r))}}}else if(s!==void 0){if(Array.isArray(a))for(let i=0,o=d.length;i<o;i++){let o=d[i],p=a[o.materialIndex],m=Math.max(o.start,f.start),h=Math.min(s.count,Math.min(o.start+o.count,f.start+f.count));for(let i=m,a=h;i<a;i+=3){let a=i,s=i+1,d=i+2;r=$n(this,p,e,n,c,l,u,a,s,d),r&&(r.faceIndex=Math.floor(i/3),r.face.materialIndex=o.materialIndex,t.push(r))}}else{let i=Math.max(0,f.start),o=Math.min(s.count,f.start+f.count);for(let s=i,d=o;s<d;s+=3){let i=s,o=s+1,d=s+2;r=$n(this,a,e,n,c,l,u,i,o,d),r&&(r.faceIndex=Math.floor(s/3),t.push(r))}}}}};function Qn(e,t,n,r,i,a,o,s){let c;if(c=t.side===1?r.intersectTriangle(o,a,i,!0,s):r.intersectTriangle(i,a,o,t.side===0,s),c===null)return null;Xn.copy(s),Xn.applyMatrix4(e.matrixWorld);let l=n.ray.origin.distanceTo(Xn);return l<n.near||l>n.far?null:{distance:l,point:Xn.clone(),object:e}}function $n(e,t,n,r,i,a,o,s,c,l){e.getVertexAttribute(`position`,s,Rn),e.getVertexAttribute(`position`,c,zn),e.getVertexAttribute(`position`,l,Bn);let u=Qn(e,t,n,r,Rn,zn,Bn,Yn);if(u){let t=new U;Lt.getBarycoord(Yn,Rn,zn,Bn,t),i&&(e.getVertexAttribute(`uv`,s,Wn),e.getVertexAttribute(`uv`,c,Gn),e.getVertexAttribute(`uv`,l,Kn),u.uv=new H().addScaledVector(Wn,t.x).addScaledVector(Gn,t.y).addScaledVector(Kn,t.z)),a&&(e.getVertexAttribute(`uv1`,s,Wn),e.getVertexAttribute(`uv1`,c,Gn),e.getVertexAttribute(`uv1`,l,Kn),u.uv1=new H().addScaledVector(Wn,t.x).addScaledVector(Gn,t.y).addScaledVector(Kn,t.z)),o&&(e.getVertexAttribute(`normal`,s,Vn),e.getVertexAttribute(`normal`,c,Hn),e.getVertexAttribute(`normal`,l,Un),u.normal=new U().addScaledVector(Vn,t.x).addScaledVector(Hn,t.y).addScaledVector(Un,t.z),u.normal.dot(r.direction)>0&&u.normal.multiplyScalar(-1));let n={a:s,b:c,c:l,normal:new U,materialIndex:0};Lt.getNormal(Rn,zn,Bn,n.normal),u.face=n,u.barycoord=t}return u}var er=class extends Pe{constructor(e=null,t=1,n=1,i,a,o,s,c,l=r,u=r,d,f){super(null,o,s,c,l,u,i,a,d,f),this.isDataTexture=!0,this.image={data:e,width:t,height:n},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}},tr=class extends rn{constructor(e,t,n,r=1){super(e,t,n),this.isInstancedBufferAttribute=!0,this.meshPerAttribute=r}copy(e){return super.copy(e),this.meshPerAttribute=e.meshPerAttribute,this}toJSON(){let e=super.toJSON();return e.meshPerAttribute=this.meshPerAttribute,e.isInstancedBufferAttribute=!0,e}},nr=new ze,rr=new ze,ir=[],ar=new Rt,or=new ze,sr=new Zn,cr=new dn,lr=class extends Zn{constructor(e,t,n){super(e,t),this.isInstancedMesh=!0,this.instanceMatrix=new tr(new Float32Array(n*16),16),this.instanceColor=null,this.morphTexture=null,this.previousMorphTexture=null,this.count=n,this.boundingBox=null,this.boundingSphere=null;for(let e=0;e<n;e++)this.setMatrixAt(e,or)}computeBoundingBox(){let e=this.geometry,t=this.count;this.boundingBox===null&&(this.boundingBox=new Rt),e.boundingBox===null&&e.computeBoundingBox(),this.boundingBox.makeEmpty();for(let n=0;n<t;n++)this.getMatrixAt(n,nr),ar.copy(e.boundingBox).applyMatrix4(nr),this.boundingBox.union(ar)}computeBoundingSphere(){let e=this.geometry,t=this.count;this.boundingSphere===null&&(this.boundingSphere=new dn),e.boundingSphere===null&&e.computeBoundingSphere(),this.boundingSphere.makeEmpty();for(let n=0;n<t;n++)this.getMatrixAt(n,nr),cr.copy(e.boundingSphere).applyMatrix4(nr),this.boundingSphere.union(cr)}copy(e,t){return super.copy(e,t),this.instanceMatrix.copy(e.instanceMatrix),this.morphTexture=e.morphTexture===null?null:e.morphTexture.clone(),this.instanceColor=e.instanceColor===null?null:e.instanceColor.clone(),this.count=e.count,this.boundingBox=e.boundingBox===null?null:e.boundingBox.clone(),this.boundingSphere=e.boundingSphere===null?null:e.boundingSphere.clone(),this}getColorAt(e,t){return this.instanceColor===null?t.setRGB(1,1,1):t.fromArray(this.instanceColor.array,e*3)}getMatrixAt(e,t){return t.fromArray(this.instanceMatrix.array,e*16)}getMorphAt(e,t){let n=t.morphTargetInfluences,r=this.morphTexture.source.data.data,i=e*(n.length+1)+1;for(let e=0;e<n.length;e++)n[e]=r[i+e]}raycast(e,t){let n=this.matrixWorld,r=this.count;if(sr.geometry=this.geometry,sr.material=this.material,sr.material!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),cr.copy(this.boundingSphere),cr.applyMatrix4(n),e.ray.intersectsSphere(cr)!==!1))for(let i=0;i<r;i++){this.getMatrixAt(i,nr),rr.multiplyMatrices(n,nr),sr.matrixWorld=rr,sr.raycast(e,ir);for(let e=0,n=ir.length;e<n;e++){let n=ir[e];n.instanceId=i,n.object=this,t.push(n)}ir.length=0}}setColorAt(e,t){return this.instanceColor===null&&(this.instanceColor=new tr(new Float32Array(this.instanceMatrix.count*3).fill(1),3)),t.toArray(this.instanceColor.array,e*3),this}setMatrixAt(e,t){return t.toArray(this.instanceMatrix.array,e*16),this}setMorphAt(e,t){let n=t.morphTargetInfluences,r=n.length+1;this.morphTexture===null&&(this.morphTexture=new er(new Float32Array(r*this.count),r,this.count,v,u));let i=this.morphTexture.source.data.data,a=0;for(let e=0;e<n.length;e++)a+=n[e];let o=this.geometry.morphTargetsRelative?1:1-a,s=r*e;return i[s]=o,i.set(n,s+1),this}updateMorphTargets(){}dispose(){super.dispose(),this.instanceMatrix.dispose(),this.instanceColor!==null&&this.instanceColor.dispose(),this.morphTexture!==null&&(this.morphTexture.dispose(),this.morphTexture=null),this.previousMorphTexture!==null&&(this.previousMorphTexture.dispose(),this.previousMorphTexture=null)}},ur=new dn,dr=new H(.5,.5),fr=new U,pr=class{constructor(e=new Tn,t=new Tn,n=new Tn,r=new Tn,i=new Tn,a=new Tn){this.planes=[e,t,n,r,i,a]}set(e,t,n,r,i,a){let o=this.planes;return o[0].copy(e),o[1].copy(t),o[2].copy(n),o[3].copy(r),o[4].copy(i),o[5].copy(a),this}copy(e){let t=this.planes;for(let n=0;n<6;n++)t[n].copy(e.planes[n]);return this}setFromProjectionMatrix(e,t=P,n=!1){let r=this.planes,i=e.elements,a=i[0],o=i[1],s=i[2],c=i[3],l=i[4],u=i[5],d=i[6],f=i[7],p=i[8],m=i[9],h=i[10],g=i[11],_=i[12],v=i[13],y=i[14],b=i[15];if(r[0].setComponents(c-a,f-l,g-p,b-_).normalize(),r[1].setComponents(c+a,f+l,g+p,b+_).normalize(),r[2].setComponents(c+o,f+u,g+m,b+v).normalize(),r[3].setComponents(c-o,f-u,g-m,b-v).normalize(),n)r[4].setComponents(s,d,h,y).normalize(),r[5].setComponents(c-s,f-d,g-h,b-y).normalize();else if(r[4].setComponents(c-s,f-d,g-h,b-y).normalize(),t===2e3)r[5].setComponents(c+s,f+d,g+h,b+y).normalize();else if(t===2001)r[5].setComponents(s,d,h,y).normalize();else throw Error(`THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: `+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),ur.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),ur.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(ur)}intersectsSprite(e){return ur.center.set(0,0,0),ur.radius=.7071067811865476+dr.distanceTo(e.center),ur.applyMatrix4(e.matrixWorld),this.intersectsSphere(ur)}intersectsSphere(e){let t=this.planes,n=e.center,r=-e.radius;for(let e=0;e<6;e++)if(t[e].distanceToPoint(n)<r)return!1;return!0}intersectsBox(e){let t=this.planes;for(let n=0;n<6;n++){let r=t[n];if(fr.x=r.normal.x>0?e.max.x:e.min.x,fr.y=r.normal.y>0?e.max.y:e.min.y,fr.z=r.normal.z>0?e.max.z:e.min.z,r.distanceToPoint(fr)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let n=0;n<6;n++)if(t[n].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}},mr=new ze,hr=class e{constructor(){this.coordinateSystem=P,this._frustums=[],this._count=0}setFromArrayCamera(e){let t=e.cameras,n=this._frustums;for(let e=0;e<t.length;e++){let r=t[e];mr.multiplyMatrices(r.projectionMatrix,r.matrixWorldInverse),n[e]===void 0&&(n[e]=new pr),n[e].setFromProjectionMatrix(mr,r.coordinateSystem,r.reversedDepth)}return this._count=t.length,this}getFrustum(e){return this._frustums[e]}intersectsObject(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsObject(e))return!0;return!1}intersectsSprite(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsSprite(e))return!0;return!1}intersectsSphere(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsSphere(e))return!0;return!1}intersectsBox(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].intersectsBox(e))return!0;return!1}containsPoint(e){let t=this._frustums;for(let n=0;n<this._count;n++)if(t[n].containsPoint(e))return!0;return!1}copy(e){this.coordinateSystem=e.coordinateSystem;let t=this._frustums,n=e._frustums;for(let r=0;r<e._count;r++)t[r]===void 0&&(t[r]=new pr),t[r].copy(n[r]);return this._count=e._count,this}clone(){return new e().copy(this)}},gr=class extends Dn{constructor(e){super(),this.isPointsMaterial=!0,this.type=`PointsMaterial`,this.color=new J(16777215),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.size=e.size,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},_r=new ze,vr=new Mn,yr=new dn,br=new U,xr=class extends pt{constructor(e=new xn,t=new gr){super(),this.isPoints=!0,this.type=`Points`,this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.morphTargetInfluences=e.morphTargetInfluences===void 0?void 0:e.morphTargetInfluences.slice(),this.morphTargetDictionary=e.morphTargetDictionary===void 0?void 0:Object.assign({},e.morphTargetDictionary),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let n=this.geometry,r=this.matrixWorld,i=e.params.Points.threshold,a=n.drawRange;if(n.boundingSphere===null&&n.computeBoundingSphere(),yr.copy(n.boundingSphere),yr.applyMatrix4(r),yr.radius+=i,e.ray.intersectsSphere(yr)===!1)return;_r.copy(r).invert(),vr.copy(e.ray).applyMatrix4(_r);let o=i/r.getMaxScaleOnAxis(),s=o*o,c=n.index,l=n.attributes.position;if(c!==null){let n=Math.max(0,a.start),i=Math.min(c.count,a.start+a.count);for(let a=n,o=i;a<o;a++){let n=c.getX(a);br.fromBufferAttribute(l,n),Sr(br,n,s,r,e,t,this)}}else{let n=Math.max(0,a.start),i=Math.min(l.count,a.start+a.count);for(let a=n,o=i;a<o;a++)br.fromBufferAttribute(l,a),Sr(br,a,s,r,e,t,this)}}updateMorphTargets(){let e=this.geometry.morphAttributes,t=Object.keys(e);if(t.length>0){let n=e[t[0]];if(n!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let e=0,t=n.length;e<t;e++){let t=n[e].name||String(e);this.morphTargetInfluences.push(0),this.morphTargetDictionary[t]=e}}}}};function Sr(e,t,n,r,i,a,o){let s=vr.distanceSqToPoint(e);if(s<n){let n=new U;vr.closestPointToPoint(e,n),n.applyMatrix4(r);let c=i.ray.origin.distanceTo(n);if(c<i.near||c>i.far)return;a.push({distance:c,distanceToRay:Math.sqrt(s),point:n,index:t,face:null,faceIndex:null,barycoord:null,object:o})}}var Cr=class extends Pe{constructor(e=[],t=301,n,r,i,a,o,s,c,l){super(e,t,n,r,i,a,o,s,c,l),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},wr=class extends Pe{constructor(e,t,n,r,i,a,o,s,c){super(e,t,n,r,i,a,o,s,c),this.isCanvasTexture=!0,this.needsUpdate=!0}},Tr=class extends Pe{constructor(e,t,n=l,i,a,o,s=r,c=r,u,d=g,f=1){if(d!==1026&&d!==1027)throw Error(`THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat`);super({width:e,height:t,depth:f},i,a,o,s,c,d,n,u),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.source=new je(Object.assign({},e.image)),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return t.compareFunction=this.compareFunction,t}},Er=class extends Tr{constructor(e,t=l,n=301,i,a,o=r,s=r,c,u=g){let d={width:e,height:e,depth:1},f=[d,d,d,d,d,d];super(e,e,t,n,i,a,o,s,c,u),this.image=f,this.isCubeDepthTexture=!0,this.isCubeTexture=!0}get images(){return this.image}set images(e){this.image=e}},Dr=class extends Pe{constructor(e=null){super(),this.sourceTexture=e,this.isExternalTexture=!0}copy(e){return super.copy(e),this.sourceTexture=e.sourceTexture,this}},Or=class e extends xn{constructor(e=1,t=1,n=1,r=1,i=1,a=1){super(),this.type=`BoxGeometry`,this.parameters={width:e,height:t,depth:n,widthSegments:r,heightSegments:i,depthSegments:a};let o=this;r=Math.floor(r),i=Math.floor(i),a=Math.floor(a);let s=[],c=[],l=[],u=[],d=0,f=0;p(`z`,`y`,`x`,-1,-1,n,t,e,a,i,0),p(`z`,`y`,`x`,1,-1,n,t,-e,a,i,1),p(`x`,`z`,`y`,1,1,e,n,t,r,a,2),p(`x`,`z`,`y`,1,-1,e,n,-t,r,a,3),p(`x`,`y`,`z`,1,-1,e,t,n,r,i,4),p(`x`,`y`,`z`,-1,-1,e,t,-n,r,i,5),this.setIndex(s),this.setAttribute(`position`,new sn(c,3)),this.setAttribute(`normal`,new sn(l,3)),this.setAttribute(`uv`,new sn(u,2));function p(e,t,n,r,i,a,p,m,h,g,_){let v=a/h,y=p/g,b=a/2,x=p/2,S=m/2,C=h+1,w=g+1,T=0,E=0,D=new U;for(let a=0;a<w;a++){let o=a*y-x;for(let s=0;s<C;s++)D[e]=(s*v-b)*r,D[t]=o*i,D[n]=S,c.push(D.x,D.y,D.z),D[e]=0,D[t]=0,D[n]=m>0?1:-1,l.push(D.x,D.y,D.z),u.push(s/h),u.push(1-a/g),T+=1}for(let e=0;e<g;e++)for(let t=0;t<h;t++){let n=d+t+C*e,r=d+t+C*(e+1),i=d+(t+1)+C*(e+1),a=d+(t+1)+C*e;s.push(n,r,a),s.push(r,i,a),E+=6}o.addGroup(f,E,_),f+=E,d+=T}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.width,t.height,t.depth,t.widthSegments,t.heightSegments,t.depthSegments)}},kr=class e extends xn{constructor(e=1,t=32,n=0,r=Math.PI*2){super(),this.type=`CircleGeometry`,this.parameters={radius:e,segments:t,thetaStart:n,thetaLength:r},t=Math.max(3,t);let i=[],a=[],o=[],s=[],c=new U,l=new H;a.push(0,0,0),o.push(0,0,1),s.push(.5,.5);for(let i=0,u=3;i<=t;i++,u+=3){let d=n+i/t*r;c.x=e*Math.cos(d),c.y=e*Math.sin(d),a.push(c.x,c.y,c.z),o.push(0,0,1),l.x=(a[u]/e+1)/2,l.y=(a[u+1]/e+1)/2,s.push(l.x,l.y)}for(let e=1;e<=t;e++)i.push(e,e+1,0);this.setIndex(i),this.setAttribute(`position`,new sn(a,3)),this.setAttribute(`normal`,new sn(o,3)),this.setAttribute(`uv`,new sn(s,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.radius,t.segments,t.thetaStart,t.thetaLength)}},Ar=class e extends xn{constructor(e=1,t=1,n=1,r=32,i=1,a=!1,o=0,s=Math.PI*2){super(),this.type=`CylinderGeometry`,this.parameters={radiusTop:e,radiusBottom:t,height:n,radialSegments:r,heightSegments:i,openEnded:a,thetaStart:o,thetaLength:s};let c=this;r=Math.floor(r),i=Math.floor(i);let l=[],u=[],d=[],f=[],p=0,m=[],h=n/2,g=0;_(),a===!1&&(e>0&&v(!0),t>0&&v(!1)),this.setIndex(l),this.setAttribute(`position`,new sn(u,3)),this.setAttribute(`normal`,new sn(d,3)),this.setAttribute(`uv`,new sn(f,2));function _(){let a=new U,_=new U,v=0,y=(t-e)/n;for(let c=0;c<=i;c++){let l=[],g=c/i,v=g*(t-e)+e;for(let e=0;e<=r;e++){let t=e/r,i=t*s+o,c=Math.sin(i),m=Math.cos(i);_.x=v*c,_.y=-g*n+h,_.z=v*m,u.push(_.x,_.y,_.z),a.set(c,y,m).normalize(),d.push(a.x,a.y,a.z),f.push(t,1-g),l.push(p++)}m.push(l)}for(let n=0;n<r;n++)for(let r=0;r<i;r++){let a=m[r][n],o=m[r+1][n],s=m[r+1][n+1],c=m[r][n+1];(e>0||r!==0)&&(l.push(a,o,c),v+=3),(t>0||r!==i-1)&&(l.push(o,s,c),v+=3)}c.addGroup(g,v,0),g+=v}function v(n){let i=p,a=new H,m=new U,_=0,v=n===!0?e:t,y=n===!0?1:-1;for(let e=1;e<=r;e++)u.push(0,h*y,0),d.push(0,y,0),f.push(.5,.5),p++;let b=p;for(let e=0;e<=r;e++){let t=e/r*s+o,n=Math.cos(t),i=Math.sin(t);m.x=v*i,m.y=h*y,m.z=v*n,u.push(m.x,m.y,m.z),d.push(0,y,0),a.x=n*.5+.5,a.y=i*.5*y+.5,f.push(a.x,a.y),p++}for(let e=0;e<r;e++){let t=i+e,r=b+e;n===!0?l.push(r,r+1,t):l.push(r+1,r,t),_+=3}c.addGroup(g,_,n===!0?1:2),g+=_}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.radiusTop,t.radiusBottom,t.height,t.radialSegments,t.heightSegments,t.openEnded,t.thetaStart,t.thetaLength)}},jr=class e extends Ar{constructor(e=1,t=1,n=32,r=1,i=!1,a=0,o=Math.PI*2){super(0,e,t,n,r,i,a,o),this.type=`ConeGeometry`,this.parameters={radius:e,height:t,radialSegments:n,heightSegments:r,openEnded:i,thetaStart:a,thetaLength:o}}static fromJSON(t){return new e(t.radius,t.height,t.radialSegments,t.heightSegments,t.openEnded,t.thetaStart,t.thetaLength)}},Mr=class e extends xn{constructor(e=[],t=[],n=1,r=0){super(),this.type=`PolyhedronGeometry`,this.parameters={vertices:e,indices:t,radius:n,detail:r};let i=[],a=[];o(r),c(n),l(),this.setAttribute(`position`,new sn(i,3)),this.setAttribute(`normal`,new sn(i.slice(),3)),this.setAttribute(`uv`,new sn(a,2)),r===0?this.computeVertexNormals():this.normalizeNormals();function o(e){let n=new U,r=new U,i=new U;for(let a=0;a<t.length;a+=3)f(t[a+0],n),f(t[a+1],r),f(t[a+2],i),s(n,r,i,e)}function s(e,t,n,r){let i=r+1,a=[];for(let r=0;r<=i;r++){a[r]=[];let o=e.clone().lerp(n,r/i),s=t.clone().lerp(n,r/i),c=i-r;for(let e=0;e<=c;e++)e===0&&r===i?a[r][e]=o:a[r][e]=o.clone().lerp(s,e/c)}for(let e=0;e<i;e++)for(let t=0;t<2*(i-e)-1;t++){let n=Math.floor(t/2);t%2==0?(d(a[e][n+1]),d(a[e+1][n]),d(a[e][n])):(d(a[e][n+1]),d(a[e+1][n+1]),d(a[e+1][n]))}}function c(e){let t=new U;for(let n=0;n<i.length;n+=3)t.x=i[n+0],t.y=i[n+1],t.z=i[n+2],t.normalize().multiplyScalar(e),i[n+0]=t.x,i[n+1]=t.y,i[n+2]=t.z}function l(){let e=new U;for(let t=0;t<i.length;t+=3){e.x=i[t+0],e.y=i[t+1],e.z=i[t+2];let n=h(e)/2/Math.PI+.5,r=g(e)/Math.PI+.5;a.push(n,1-r)}p(),u()}function u(){for(let e=0;e<a.length;e+=6){let t=a[e+0],n=a[e+2],r=a[e+4];Math.max(t,n,r)>.9&&Math.min(t,n,r)<.1&&(t<.2&&(a[e+0]+=1),n<.2&&(a[e+2]+=1),r<.2&&(a[e+4]+=1))}}function d(e){i.push(e.x,e.y,e.z)}function f(t,n){let r=t*3;n.x=e[r+0],n.y=e[r+1],n.z=e[r+2]}function p(){let e=new U,t=new U,n=new U,r=new U,o=new H,s=new H,c=new H;for(let l=0,u=0;l<i.length;l+=9,u+=6){e.set(i[l+0],i[l+1],i[l+2]),t.set(i[l+3],i[l+4],i[l+5]),n.set(i[l+6],i[l+7],i[l+8]),o.set(a[u+0],a[u+1]),s.set(a[u+2],a[u+3]),c.set(a[u+4],a[u+5]),r.copy(e).add(t).add(n).divideScalar(3);let d=h(r);m(o,u+0,e,d),m(s,u+2,t,d),m(c,u+4,n,d)}}function m(e,t,n,r){r<0&&e.x===1&&(a[t]=e.x-1),n.x===0&&n.z===0&&(a[t]=r/2/Math.PI+.5)}function h(e){return Math.atan2(e.z,-e.x)}function g(e){return Math.atan2(-e.y,Math.sqrt(e.x*e.x+e.z*e.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.vertices,t.indices,t.radius,t.detail)}},Nr=class{constructor(){this.type=`Curve`,this.arcLengthDivisions=200,this.needsUpdate=!1,this.cacheArcLengths=null}getPoint(){R(`Curve: .getPoint() not implemented.`)}getPointAt(e,t){let n=this.getUtoTmapping(e);return this.getPoint(n,t)}getPoints(e=5){let t=[];for(let n=0;n<=e;n++)t.push(this.getPoint(n/e));return t}getSpacedPoints(e=5){let t=[];for(let n=0;n<=e;n++)t.push(this.getPointAt(n/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],n,r=this.getPoint(0),i=0;t.push(0);for(let a=1;a<=e;a++)n=this.getPoint(a/e),i+=n.distanceTo(r),t.push(i),r=n;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t=null){let n=this.getLengths(),r=0,i=n.length,a;a=t||e*n[i-1];let o=0,s=i-1,c;for(;o<=s;)if(r=Math.floor(o+(s-o)/2),c=n[r]-a,c<0)o=r+1;else if(c>0)s=r-1;else{s=r;break}if(r=s,n[r]===a)return r/(i-1);let l=n[r],u=n[r+1]-l,d=(a-l)/u;return(r+d)/(i-1)}getTangent(e,t){let n=1e-4,r=e-n,i=e+n;r<0&&(r=0),i>1&&(i=1);let a=this.getPoint(r),o=this.getPoint(i),s=t||(a.isVector2?new H:new U);return s.copy(o).sub(a).normalize(),s}getTangentAt(e,t){let n=this.getUtoTmapping(e);return this.getTangent(n,t)}computeFrenetFrames(e,t=!1){let n=new U,r=[],i=[],a=[],o=new U,s=new ze;for(let t=0;t<=e;t++){let n=t/e;r[t]=this.getTangentAt(n,new U)}i[0]=new U,a[0]=new U;let c=Number.MAX_VALUE,l=Math.abs(r[0].x),u=Math.abs(r[0].y),d=Math.abs(r[0].z);l<=c&&(c=l,n.set(1,0,0)),u<=c&&(c=u,n.set(0,1,0)),d<=c&&n.set(0,0,1),o.crossVectors(r[0],n).normalize(),i[0].crossVectors(r[0],o),a[0].crossVectors(r[0],i[0]);for(let t=1;t<=e;t++){if(i[t]=i[t-1].clone(),a[t]=a[t-1].clone(),o.crossVectors(r[t-1],r[t]),o.length()>2**-52){o.normalize();let e=Math.acos(V(r[t-1].dot(r[t]),-1,1));i[t].applyMatrix4(s.makeRotationAxis(o,e))}a[t].crossVectors(r[t],i[t])}if(t===!0){let t=Math.acos(V(i[0].dot(i[e]),-1,1));t/=e,r[0].dot(o.crossVectors(i[0],i[e]))>0&&(t=-t);for(let n=1;n<=e;n++)i[n].applyMatrix4(s.makeRotationAxis(r[n],t*n)),a[n].crossVectors(r[n],i[n])}return{tangents:r,normals:i,binormals:a}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this.cacheArcLengths=null,this}toJSON(){let e={metadata:{version:4.7,type:`Curve`,generator:`Curve.toJSON`}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this.cacheArcLengths=null,this}},Pr=class extends Nr{constructor(e=0,t=0,n=1,r=1,i=0,a=Math.PI*2,o=!1,s=0){super(),this.isEllipseCurve=!0,this.type=`EllipseCurve`,this.aX=e,this.aY=t,this.xRadius=n,this.yRadius=r,this.aStartAngle=i,this.aEndAngle=a,this.aClockwise=o,this.aRotation=s}getPoint(e,t=new H){let n=t,r=Math.PI*2,i=this.aEndAngle-this.aStartAngle,a=Math.abs(i)<2**-52;for(;i<0;)i+=r;for(;i>r;)i-=r;i<2**-52&&(i=a?0:r),this.aClockwise===!0&&!a&&(i===r?i=-r:i-=r);let o=this.aStartAngle+e*i,s=this.aX+this.xRadius*Math.cos(o),c=this.aY+this.yRadius*Math.sin(o);if(this.aRotation!==0){let e=Math.cos(this.aRotation),t=Math.sin(this.aRotation),n=s-this.aX,r=c-this.aY;s=n*e-r*t+this.aX,c=n*t+r*e+this.aY}return n.set(s,c)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){let e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}},Fr=class extends Pr{constructor(e,t,n,r,i,a){super(e,t,n,n,r,i,a),this.isArcCurve=!0,this.type=`ArcCurve`}};function Ir(){let e=0,t=0,n=0,r=0;function i(i,a,o,s){e=i,t=o,n=-3*i+3*a-2*o-s,r=2*i-2*a+o+s}return{initCatmullRom:function(e,t,n,r,a){i(t,n,a*(n-e),a*(r-t))},initNonuniformCatmullRom:function(e,t,n,r,a,o,s){let c=(t-e)/a-(n-e)/(a+o)+(n-t)/o,l=(n-t)/o-(r-t)/(o+s)+(r-n)/s;c*=o,l*=o,i(t,n,c,l)},calc:function(i){let a=i*i,o=a*i;return e+t*i+n*a+r*o}}}var Lr=new U,Rr=new U,zr=new Ir,Br=new Ir,Vr=new Ir,Hr=class extends Nr{constructor(e=[],t=!1,n=`centripetal`,r=.5){super(),this.isCatmullRomCurve3=!0,this.type=`CatmullRomCurve3`,this.points=e,this.closed=t,this.curveType=n,this.tension=r}getPoint(e,t=new U){let n=t,r=this.points,i=r.length,a=(i-+!this.closed)*e,o=Math.floor(a),s=a-o;this.closed?o+=o>0?0:(Math.floor(Math.abs(o)/i)+1)*i:s===0&&o===i-1&&(o=i-2,s=1);let c,l;this.closed||o>0?c=r[(o-1)%i]:(Rr.subVectors(r[0],r[1]).add(r[0]),c=Rr);let u=r[o%i],d=r[(o+1)%i];if(this.closed||o+2<i?l=r[(o+2)%i]:(Lr.subVectors(r[i-1],r[i-2]).add(r[i-1]),l=Lr),this.curveType===`centripetal`||this.curveType===`chordal`){let e=this.curveType===`chordal`?.5:.25,t=c.distanceToSquared(u)**+e,n=u.distanceToSquared(d)**+e,r=d.distanceToSquared(l)**+e;n<1e-4&&(n=1),t<1e-4&&(t=n),r<1e-4&&(r=n),zr.initNonuniformCatmullRom(c.x,u.x,d.x,l.x,t,n,r),Br.initNonuniformCatmullRom(c.y,u.y,d.y,l.y,t,n,r),Vr.initNonuniformCatmullRom(c.z,u.z,d.z,l.z,t,n,r)}else this.curveType===`catmullrom`&&(zr.initCatmullRom(c.x,u.x,d.x,l.x,this.tension),Br.initCatmullRom(c.y,u.y,d.y,l.y,this.tension),Vr.initCatmullRom(c.z,u.z,d.z,l.z,this.tension));return n.set(zr.calc(s),Br.calc(s),Vr.calc(s)),n}copy(e){super.copy(e),this.points=[];for(let t=0,n=e.points.length;t<n;t++){let n=e.points[t];this.points.push(n.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,n=this.points.length;t<n;t++){let n=this.points[t];e.points.push(n.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,n=e.points.length;t<n;t++){let n=e.points[t];this.points.push(new U().fromArray(n))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function Ur(e,t,n,r,i){let a=(r-t)*.5,o=(i-n)*.5,s=e*e,c=e*s;return(2*n-2*r+a+o)*c+(-3*n+3*r-2*a-o)*s+a*e+n}function Wr(e,t){let n=1-e;return n*n*t}function Gr(e,t){return 2*(1-e)*e*t}function Kr(e,t){return e*e*t}function qr(e,t,n,r){return Wr(e,t)+Gr(e,n)+Kr(e,r)}function Jr(e,t){let n=1-e;return n*n*n*t}function Yr(e,t){let n=1-e;return 3*n*n*e*t}function Xr(e,t){return 3*(1-e)*e*e*t}function Zr(e,t){return e*e*e*t}function Qr(e,t,n,r,i){return Jr(e,t)+Yr(e,n)+Xr(e,r)+Zr(e,i)}var $r=class extends Nr{constructor(e=new H,t=new H,n=new H,r=new H){super(),this.isCubicBezierCurve=!0,this.type=`CubicBezierCurve`,this.v0=e,this.v1=t,this.v2=n,this.v3=r}getPoint(e,t=new H){let n=t,r=this.v0,i=this.v1,a=this.v2,o=this.v3;return n.set(Qr(e,r.x,i.x,a.x,o.x),Qr(e,r.y,i.y,a.y,o.y)),n}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},ei=class extends Nr{constructor(e=new U,t=new U,n=new U,r=new U){super(),this.isCubicBezierCurve3=!0,this.type=`CubicBezierCurve3`,this.v0=e,this.v1=t,this.v2=n,this.v3=r}getPoint(e,t=new U){let n=t,r=this.v0,i=this.v1,a=this.v2,o=this.v3;return n.set(Qr(e,r.x,i.x,a.x,o.x),Qr(e,r.y,i.y,a.y,o.y),Qr(e,r.z,i.z,a.z,o.z)),n}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},ti=class extends Nr{constructor(e=new H,t=new H){super(),this.isLineCurve=!0,this.type=`LineCurve`,this.v1=e,this.v2=t}getPoint(e,t=new H){let n=t;return e===1?n.copy(this.v2):(n.copy(this.v2).sub(this.v1),n.multiplyScalar(e).add(this.v1)),n}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new H){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},ni=class extends Nr{constructor(e=new U,t=new U){super(),this.isLineCurve3=!0,this.type=`LineCurve3`,this.v1=e,this.v2=t}getPoint(e,t=new U){let n=t;return e===1?n.copy(this.v2):(n.copy(this.v2).sub(this.v1),n.multiplyScalar(e).add(this.v1)),n}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new U){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},ri=class extends Nr{constructor(e=new H,t=new H,n=new H){super(),this.isQuadraticBezierCurve=!0,this.type=`QuadraticBezierCurve`,this.v0=e,this.v1=t,this.v2=n}getPoint(e,t=new H){let n=t,r=this.v0,i=this.v1,a=this.v2;return n.set(qr(e,r.x,i.x,a.x),qr(e,r.y,i.y,a.y)),n}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},ii=class extends Nr{constructor(e=new U,t=new U,n=new U){super(),this.isQuadraticBezierCurve3=!0,this.type=`QuadraticBezierCurve3`,this.v0=e,this.v1=t,this.v2=n}getPoint(e,t=new U){let n=t,r=this.v0,i=this.v1,a=this.v2;return n.set(qr(e,r.x,i.x,a.x),qr(e,r.y,i.y,a.y),qr(e,r.z,i.z,a.z)),n}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},ai=class extends Nr{constructor(e=[]){super(),this.isSplineCurve=!0,this.type=`SplineCurve`,this.points=e}getPoint(e,t=new H){let n=t,r=this.points,i=(r.length-1)*e,a=Math.floor(i),o=i-a,s=r[a===0?a:a-1],c=r[a],l=r[a>r.length-2?r.length-1:a+1],u=r[a>r.length-3?r.length-1:a+2];return n.set(Ur(o,s.x,c.x,l.x,u.x),Ur(o,s.y,c.y,l.y,u.y)),n}copy(e){super.copy(e),this.points=[];for(let t=0,n=e.points.length;t<n;t++){let n=e.points[t];this.points.push(n.clone())}return this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,n=this.points.length;t<n;t++){let n=this.points[t];e.points.push(n.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,n=e.points.length;t<n;t++){let n=e.points[t];this.points.push(new H().fromArray(n))}return this}},oi=Object.freeze({__proto__:null,ArcCurve:Fr,CatmullRomCurve3:Hr,CubicBezierCurve:$r,CubicBezierCurve3:ei,EllipseCurve:Pr,LineCurve:ti,LineCurve3:ni,QuadraticBezierCurve:ri,QuadraticBezierCurve3:ii,SplineCurve:ai}),si=class extends Nr{constructor(){super(),this.type=`CurvePath`,this.curves=[],this.autoClose=!1,this.cacheLengths=null}add(e){this.curves.push(e)}closePath(){let e=this.curves[0].getPoint(0),t=this.curves[this.curves.length-1].getPoint(1);if(!e.equals(t)){let n=e.isVector2===!0?`LineCurve`:`LineCurve3`;this.curves.push(new oi[n](t,e))}return this}getPoint(e,t){let n=e*this.getLength(),r=this.getCurveLengths(),i=0;for(;i<r.length;){if(r[i]>=n){let e=r[i]-n,a=this.curves[i],o=a.getLength(),s=o===0?0:1-e/o;return a.getPointAt(s,t)}i++}return null}getLength(){let e=this.getCurveLengths();return e[e.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let e=[],t=0;for(let n=0,r=this.curves.length;n<r;n++)t+=this.curves[n].getLength(),e.push(t);return this.cacheLengths=e,e}getSpacedPoints(e=40){let t=[];for(let n=0;n<=e;n++)t.push(this.getPoint(n/e));return this.autoClose&&t.push(t[0]),t}getPoints(e=12){let t=[],n;for(let r=0,i=this.curves;r<i.length;r++){let a=i[r],o=a.isEllipseCurve?e*2:a.isLineCurve||a.isLineCurve3?1:a.isSplineCurve?e*a.points.length:e,s=a.getPoints(o);for(let e=0;e<s.length;e++){let r=s[e];n&&n.equals(r)||(t.push(r),n=r)}}return this.autoClose&&t.length>1&&!t[t.length-1].equals(t[0])&&t.push(t[0]),t}copy(e){super.copy(e),this.curves=[];for(let t=0,n=e.curves.length;t<n;t++){let n=e.curves[t];this.curves.push(n.clone())}return this.autoClose=e.autoClose,this.cacheLengths=null,this}toJSON(){let e=super.toJSON();e.autoClose=this.autoClose,e.curves=[];for(let t=0,n=this.curves.length;t<n;t++){let n=this.curves[t];e.curves.push(n.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.autoClose=e.autoClose,this.curves=[];for(let t=0,n=e.curves.length;t<n;t++){let n=e.curves[t];this.curves.push(new oi[n.type]().fromJSON(n))}return this.cacheLengths=null,this}},ci=class extends si{constructor(e){super(),this.type=`Path`,this.currentPoint=new H,e&&this.setFromPoints(e)}setFromPoints(e){this.moveTo(e[0].x,e[0].y);for(let t=1,n=e.length;t<n;t++)this.lineTo(e[t].x,e[t].y);return this}moveTo(e,t){return this.currentPoint.set(e,t),this}lineTo(e,t){let n=new ti(this.currentPoint.clone(),new H(e,t));return this.curves.push(n),this.currentPoint.set(e,t),this}quadraticCurveTo(e,t,n,r){let i=new ri(this.currentPoint.clone(),new H(e,t),new H(n,r));return this.curves.push(i),this.currentPoint.set(n,r),this}bezierCurveTo(e,t,n,r,i,a){let o=new $r(this.currentPoint.clone(),new H(e,t),new H(n,r),new H(i,a));return this.curves.push(o),this.currentPoint.set(i,a),this}splineThru(e){let t=new ai([this.currentPoint.clone()].concat(e));return this.curves.push(t),this.currentPoint.copy(e[e.length-1]),this}arc(e,t,n,r,i,a){let o=this.currentPoint.x,s=this.currentPoint.y;return this.absarc(e+o,t+s,n,r,i,a),this}absarc(e,t,n,r,i,a){return this.absellipse(e,t,n,n,r,i,a),this}ellipse(e,t,n,r,i,a,o,s){let c=this.currentPoint.x,l=this.currentPoint.y;return this.absellipse(e+c,t+l,n,r,i,a,o,s),this}absellipse(e,t,n,r,i,a,o,s){let c=new Pr(e,t,n,r,i,a,o,s);if(this.curves.length>0){let e=c.getPoint(0);e.equals(this.currentPoint)||this.lineTo(e.x,e.y)}this.curves.push(c);let l=c.getPoint(1);return this.currentPoint.copy(l),this}copy(e){return super.copy(e),this.currentPoint.copy(e.currentPoint),this}toJSON(){let e=super.toJSON();return e.currentPoint=this.currentPoint.toArray(),e}fromJSON(e){return super.fromJSON(e),this.currentPoint.fromArray(e.currentPoint),this}},li=class extends ci{constructor(e){super(e),this.uuid=de(),this.type=`Shape`,this.holes=[]}getPointsHoles(e){let t=[];for(let n=0,r=this.holes.length;n<r;n++)t[n]=this.holes[n].getPoints(e);return t}extractPoints(e){return{shape:this.getPoints(e),holes:this.getPointsHoles(e)}}copy(e){super.copy(e),this.holes=[];for(let t=0,n=e.holes.length;t<n;t++){let n=e.holes[t];this.holes.push(n.clone())}return this}toJSON(){let e=super.toJSON();e.uuid=this.uuid,e.holes=[];for(let t=0,n=this.holes.length;t<n;t++){let n=this.holes[t];e.holes.push(n.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.uuid=e.uuid,this.holes=[];for(let t=0,n=e.holes.length;t<n;t++){let n=e.holes[t];this.holes.push(new ci().fromJSON(n))}return this}};function ui(e,t,n=2){let r=t&&t.length,i=r?t[0]*n:e.length,a=di(e,0,i,n,!0),o=[];if(!a||a.next===a.prev)return o;let s,c,l;if(r&&(a=vi(e,t,a,n)),e.length>80*n){s=e[0],c=e[1];let t=s,r=c;for(let a=n;a<i;a+=n){let n=e[a],i=e[a+1];n<s&&(s=n),i<c&&(c=i),n>t&&(t=n),i>r&&(r=i)}l=Math.max(t-s,r-c),l=l===0?0:32767/l}return pi(a,o,n,s,c,l,0),o}function di(e,t,n,r,i){let a;if(i===Hi(e,t,n,r)>0)for(let i=t;i<n;i+=r)a=zi(i/r|0,e[i],e[i+1],a);else for(let i=n-r;i>=t;i-=r)a=zi(i/r|0,e[i],e[i+1],a);return a&&ji(a,a.next)&&(Bi(a),a=a.next),a}function fi(e,t){if(!e)return e;t||=e;let n=e,r;do if(r=!1,!n.steiner&&(ji(n,n.next)||Ai(n.prev,n,n.next)===0)){if(Bi(n),n=t=n.prev,n===n.next)break;r=!0}else n=n.next;while(r||n!==t);return t}function pi(e,t,n,r,i,a,o){if(!e)return;!o&&a&&Ci(e,r,i,a);let s=e;for(;e.prev!==e.next;){let c=e.prev,l=e.next;if(a?hi(e,r,i,a):mi(e))t.push(c.i,e.i,l.i),Bi(e),e=l.next,s=l.next;else if(e=l,e===s){o?o===1?(e=gi(fi(e),t),pi(e,t,n,r,i,a,2)):o===2&&_i(e,t,n,r,i,a):pi(fi(e),t,n,r,i,a,1);break}}}function mi(e){let t=e.prev,n=e,r=e.next;if(Ai(t,n,r)>=0)return!1;let i=t.x,a=n.x,o=r.x,s=t.y,c=n.y,l=r.y,u=Math.min(i,a,o),d=Math.min(s,c,l),f=Math.max(i,a,o),p=Math.max(s,c,l),m=r.next;for(;m!==t;){if(m.x>=u&&m.x<=f&&m.y>=d&&m.y<=p&&Oi(i,s,a,c,o,l,m.x,m.y)&&Ai(m.prev,m,m.next)>=0)return!1;m=m.next}return!0}function hi(e,t,n,r){let i=e.prev,a=e,o=e.next;if(Ai(i,a,o)>=0)return!1;let s=i.x,c=a.x,l=o.x,u=i.y,d=a.y,f=o.y,p=Math.min(s,c,l),m=Math.min(u,d,f),h=Math.max(s,c,l),g=Math.max(u,d,f),_=Ti(p,m,t,n,r),v=Ti(h,g,t,n,r),y=e.prevZ,b=e.nextZ;for(;y&&y.z>=_&&b&&b.z<=v;){if(y.x>=p&&y.x<=h&&y.y>=m&&y.y<=g&&y!==i&&y!==o&&Oi(s,u,c,d,l,f,y.x,y.y)&&Ai(y.prev,y,y.next)>=0||(y=y.prevZ,b.x>=p&&b.x<=h&&b.y>=m&&b.y<=g&&b!==i&&b!==o&&Oi(s,u,c,d,l,f,b.x,b.y)&&Ai(b.prev,b,b.next)>=0))return!1;b=b.nextZ}for(;y&&y.z>=_;){if(y.x>=p&&y.x<=h&&y.y>=m&&y.y<=g&&y!==i&&y!==o&&Oi(s,u,c,d,l,f,y.x,y.y)&&Ai(y.prev,y,y.next)>=0)return!1;y=y.prevZ}for(;b&&b.z<=v;){if(b.x>=p&&b.x<=h&&b.y>=m&&b.y<=g&&b!==i&&b!==o&&Oi(s,u,c,d,l,f,b.x,b.y)&&Ai(b.prev,b,b.next)>=0)return!1;b=b.nextZ}return!0}function gi(e,t){let n=e;do{let r=n.prev,i=n.next.next;!ji(r,i)&&Mi(r,n,n.next,i)&&Ii(r,i)&&Ii(i,r)&&(t.push(r.i,n.i,i.i),Bi(n),Bi(n.next),n=e=i),n=n.next}while(n!==e);return fi(n)}function _i(e,t,n,r,i,a){let o=e;do{let e=o.next.next;for(;e!==o.prev;){if(o.i!==e.i&&ki(o,e)){let s=Ri(o,e);o=fi(o,o.next),s=fi(s,s.next),pi(o,t,n,r,i,a,0),pi(s,t,n,r,i,a,0);return}e=e.next}o=o.next}while(o!==e)}function vi(e,t,n,r){let i=[];for(let n=0,a=t.length;n<a;n++){let o=di(e,t[n]*r,n<a-1?t[n+1]*r:e.length,r,!1);o===o.next&&(o.steiner=!0),i.push(Ei(o))}i.sort(yi);for(let e=0;e<i.length;e++)n=bi(i[e],n);return n}function yi(e,t){let n=e.x-t.x;return n===0&&(n=e.y-t.y,n===0&&(n=(e.next.y-e.y)/(e.next.x-e.x)-(t.next.y-t.y)/(t.next.x-t.x))),n}function bi(e,t){let n=xi(e,t);if(!n)return t;let r=Ri(n,e);return fi(r,r.next),fi(n,n.next)}function xi(e,t){let n=t,r=e.x,i=e.y,a=-1/0,o;if(ji(e,n))return n;do{if(ji(e,n.next))return n.next;if(i<=n.y&&i>=n.next.y&&n.next.y!==n.y){let e=n.x+(i-n.y)*(n.next.x-n.x)/(n.next.y-n.y);if(e<=r&&e>a&&(a=e,o=n.x<n.next.x?n:n.next,e===r))return o}n=n.next}while(n!==t);if(!o)return null;let s=o,c=o.x,l=o.y,u=1/0;n=o;do{if(r>=n.x&&n.x>=c&&r!==n.x&&Di(i<l?r:a,i,c,l,i<l?a:r,i,n.x,n.y)){let t=Math.abs(i-n.y)/(r-n.x);Ii(n,e)&&(t<u||t===u&&(n.x>o.x||n.x===o.x&&Si(o,n)))&&(o=n,u=t)}n=n.next}while(n!==s);return o}function Si(e,t){return Ai(e.prev,e,t.prev)<0&&Ai(t.next,e,e.next)<0}function Ci(e,t,n,r){let i=e;do i.z===0&&(i.z=Ti(i.x,i.y,t,n,r)),i.prevZ=i.prev,i.nextZ=i.next,i=i.next;while(i!==e);i.prevZ.nextZ=null,i.prevZ=null,wi(i)}function wi(e){let t,n=1;do{let r=e,i;e=null;let a=null;for(t=0;r;){t++;let o=r,s=0;for(let e=0;e<n&&(s++,o=o.nextZ,o);e++);let c=n;for(;s>0||c>0&&o;)s!==0&&(c===0||!o||r.z<=o.z)?(i=r,r=r.nextZ,s--):(i=o,o=o.nextZ,c--),a?a.nextZ=i:e=i,i.prevZ=a,a=i;r=o}a.nextZ=null,n*=2}while(t>1);return e}function Ti(e,t,n,r,i){return e=(e-n)*i|0,t=(t-r)*i|0,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,t=(t|t<<8)&16711935,t=(t|t<<4)&252645135,t=(t|t<<2)&858993459,t=(t|t<<1)&1431655765,e|t<<1}function Ei(e){let t=e,n=e;do(t.x<n.x||t.x===n.x&&t.y<n.y)&&(n=t),t=t.next;while(t!==e);return n}function Di(e,t,n,r,i,a,o,s){return(i-o)*(t-s)>=(e-o)*(a-s)&&(e-o)*(r-s)>=(n-o)*(t-s)&&(n-o)*(a-s)>=(i-o)*(r-s)}function Oi(e,t,n,r,i,a,o,s){return(e!==o||t!==s)&&Di(e,t,n,r,i,a,o,s)}function ki(e,t){return e.next.i!==t.i&&e.prev.i!==t.i&&!Fi(e,t)&&(Ii(e,t)&&Ii(t,e)&&Li(e,t)&&(Ai(e.prev,e,t.prev)||Ai(e,t.prev,t))||ji(e,t)&&Ai(e.prev,e,e.next)>0&&Ai(t.prev,t,t.next)>0)}function Ai(e,t,n){return(t.y-e.y)*(n.x-t.x)-(t.x-e.x)*(n.y-t.y)}function ji(e,t){return e.x===t.x&&e.y===t.y}function Mi(e,t,n,r){let i=Pi(Ai(e,t,n)),a=Pi(Ai(e,t,r)),o=Pi(Ai(n,r,e)),s=Pi(Ai(n,r,t));return!!(i!==a&&o!==s||i===0&&Ni(e,n,t)||a===0&&Ni(e,r,t)||o===0&&Ni(n,e,r)||s===0&&Ni(n,t,r))}function Ni(e,t,n){return t.x<=Math.max(e.x,n.x)&&t.x>=Math.min(e.x,n.x)&&t.y<=Math.max(e.y,n.y)&&t.y>=Math.min(e.y,n.y)}function Pi(e){return e>0?1:e<0?-1:0}function Fi(e,t){let n=e;do{if(n.i!==e.i&&n.next.i!==e.i&&n.i!==t.i&&n.next.i!==t.i&&Mi(n,n.next,e,t))return!0;n=n.next}while(n!==e);return!1}function Ii(e,t){return Ai(e.prev,e,e.next)<0?Ai(e,t,e.next)>=0&&Ai(e,e.prev,t)>=0:Ai(e,t,e.prev)<0||Ai(e,e.next,t)<0}function Li(e,t){let n=e,r=!1,i=(e.x+t.x)/2,a=(e.y+t.y)/2;do n.y>a!=n.next.y>a&&n.next.y!==n.y&&i<(n.next.x-n.x)*(a-n.y)/(n.next.y-n.y)+n.x&&(r=!r),n=n.next;while(n!==e);return r}function Ri(e,t){let n=Vi(e.i,e.x,e.y),r=Vi(t.i,t.x,t.y),i=e.next,a=t.prev;return e.next=t,t.prev=e,n.next=i,i.prev=n,r.next=n,n.prev=r,a.next=r,r.prev=a,r}function zi(e,t,n,r){let i=Vi(e,t,n);return r?(i.next=r.next,i.prev=r,r.next.prev=i,r.next=i):(i.prev=i,i.next=i),i}function Bi(e){e.next.prev=e.prev,e.prev.next=e.next,e.prevZ&&(e.prevZ.nextZ=e.nextZ),e.nextZ&&(e.nextZ.prevZ=e.prevZ)}function Vi(e,t,n){return{i:e,x:t,y:n,prev:null,next:null,z:0,prevZ:null,nextZ:null,steiner:!1}}function Hi(e,t,n,r){let i=0;for(let a=t,o=n-r;a<n;a+=r)i+=(e[o]-e[a])*(e[a+1]+e[o+1]),o=a;return i}var Ui=class{static triangulate(e,t,n=2){return ui(e,t,n)}},Wi=class e{static area(e){let t=e.length,n=0;for(let r=t-1,i=0;i<t;r=i++)n+=e[r].x*e[i].y-e[i].x*e[r].y;return n*.5}static isClockWise(t){return e.area(t)<0}static triangulateShape(e,t){let n=[],r=[],i=[];Gi(e),Ki(n,e);let a=e.length;t.forEach(Gi);for(let e=0;e<t.length;e++)r.push(a),a+=t[e].length,Ki(n,t[e]);let o=Ui.triangulate(n,r);for(let e=0;e<o.length;e+=3)i.push(o.slice(e,e+3));return i}};function Gi(e){let t=e.length;t>2&&e[t-1].equals(e[0])&&e.pop()}function Ki(e,t){for(let n=0;n<t.length;n++)e.push(t[n].x),e.push(t[n].y)}var qi=class e extends xn{constructor(e=new li([new H(.5,.5),new H(-.5,.5),new H(-.5,-.5),new H(.5,-.5)]),t={}){super(),this.type=`ExtrudeGeometry`,this.parameters={shapes:e,options:t},e=Array.isArray(e)?e:[e];let n=this,r=[],i=[];for(let t=0,n=e.length;t<n;t++){let n=e[t];a(n)}this.setAttribute(`position`,new sn(r,3)),this.setAttribute(`uv`,new sn(i,2)),this.computeVertexNormals();function a(e){let a=[],o=t.curveSegments===void 0?12:t.curveSegments,s=t.steps===void 0?1:t.steps,c=t.depth===void 0?1:t.depth,l=t.bevelEnabled===void 0||t.bevelEnabled,u=t.bevelThickness===void 0?.2:t.bevelThickness,d=t.bevelSize===void 0?u-.1:t.bevelSize,f=t.bevelOffset===void 0?0:t.bevelOffset,p=t.bevelSegments===void 0?3:t.bevelSegments,m=t.extrudePath,h=t.UVGenerator===void 0?Ji:t.UVGenerator,g,_=!1,v,y,b,x;if(m){g=m.getSpacedPoints(s),_=!0,l=!1;let e=m.isCatmullRomCurve3?m.closed:!1;v=m.computeFrenetFrames(s,e),y=new U,b=new U,x=new U}l||(p=0,u=0,d=0,f=0);let S=e.extractPoints(o),C=S.shape,w=S.holes;Wi.isClockWise(C)||(C=C.reverse());for(let e=0,t=w.length;e<t;e++){let t=w[e];Wi.isClockWise(t)&&(w[e]=t.reverse())}function T(e){let t=e[0];for(let n=1;n<=e.length;n++){let r=n%e.length,i=e[r],a=i.x-t.x,o=i.y-t.y,s=a*a+o*o,c=Math.max(Math.abs(i.x),Math.abs(i.y),Math.abs(t.x),Math.abs(t.y));s<=10000000000000001e-36*c*c?(e.splice(r,1),n--):t=i}}T(C),w.forEach(T);let E=w.length,D=C;for(let e=0;e<E;e++){let t=w[e];C=C.concat(t)}function O(e,t,n){return t||z(`ExtrudeGeometry: vec does not exist`),e.clone().addScaledVector(t,n)}let k=C.length;function A(e,t,n){let r,i,a,o=e.x-t.x,s=e.y-t.y,c=n.x-e.x,l=n.y-e.y,u=o*o+s*s,d=o*l-s*c;if(Math.abs(d)>2**-52){let d=Math.sqrt(u),f=Math.sqrt(c*c+l*l),p=t.x-s/d,m=t.y+o/d,h=n.x-l/f,g=n.y+c/f,_=((h-p)*l-(g-m)*c)/(o*l-s*c);r=p+o*_-e.x,i=m+s*_-e.y;let v=r*r+i*i;if(v<=2)return new H(r,i);a=Math.sqrt(v/2)}else{let e=!1;o>2**-52?c>2**-52&&(e=!0):o<-(2**-52)?c<-(2**-52)&&(e=!0):Math.sign(s)===Math.sign(l)&&(e=!0),e?(r=-s,i=o,a=Math.sqrt(u)):(r=o,i=s,a=Math.sqrt(u/2))}return new H(r/a,i/a)}let ee=[];for(let e=0,t=D.length,n=t-1,r=e+1;e<t;e++,n++,r++)n===t&&(n=0),r===t&&(r=0),ee[e]=A(D[e],D[n],D[r]);let j=[],M,N=ee.concat();for(let e=0,t=E;e<t;e++){let t=w[e];M=[];for(let e=0,n=t.length,r=n-1,i=e+1;e<n;e++,r++,i++)r===n&&(r=0),i===n&&(i=0),M[e]=A(t[e],t[r],t[i]);j.push(M),N=N.concat(M)}let P;if(p===0)P=Wi.triangulateShape(D,w);else{let e=[],t=[];for(let n=0;n<p;n++){let r=n/p,i=u*Math.cos(r*Math.PI/2),a=d*Math.sin(r*Math.PI/2)+f;for(let t=0,n=D.length;t<n;t++){let n=O(D[t],ee[t],a);ie(n.x,n.y,-i),r===0&&e.push(n)}for(let e=0,n=E;e<n;e++){let n=w[e];M=j[e];let o=[];for(let e=0,t=n.length;e<t;e++){let t=O(n[e],M[e],a);ie(t.x,t.y,-i),r===0&&o.push(t)}r===0&&t.push(o)}}P=Wi.triangulateShape(e,t)}let te=P.length,F=d+f;for(let e=0;e<k;e++){let t=l?O(C[e],N[e],F):C[e];_?(b.copy(v.normals[0]).multiplyScalar(t.x),y.copy(v.binormals[0]).multiplyScalar(t.y),x.copy(g[0]).add(b).add(y),ie(x.x,x.y,x.z)):ie(t.x,t.y,0)}for(let e=1;e<=s;e++)for(let t=0;t<k;t++){let n=l?O(C[t],N[t],F):C[t];_?(b.copy(v.normals[e]).multiplyScalar(n.x),y.copy(v.binormals[e]).multiplyScalar(n.y),x.copy(g[e]).add(b).add(y),ie(x.x,x.y,x.z)):ie(n.x,n.y,c/s*e)}for(let e=p-1;e>=0;e--){let t=e/p,n=u*Math.cos(t*Math.PI/2),r=d*Math.sin(t*Math.PI/2)+f;for(let e=0,t=D.length;e<t;e++){let t=O(D[e],ee[e],r);ie(t.x,t.y,c+n)}for(let e=0,t=w.length;e<t;e++){let t=w[e];M=j[e];for(let e=0,i=t.length;e<i;e++){let i=O(t[e],M[e],r);_?ie(i.x,i.y+g[s-1].y,g[s-1].x+n):ie(i.x,i.y,c+n)}}}I(),ne();function I(){let e=r.length/3;if(l){let e=0,t=k*e;for(let e=0;e<te;e++){let n=P[e];L(n[2]+t,n[1]+t,n[0]+t)}e=s+p*2,t=k*e;for(let e=0;e<te;e++){let n=P[e];L(n[0]+t,n[1]+t,n[2]+t)}}else{for(let e=0;e<te;e++){let t=P[e];L(t[2],t[1],t[0])}for(let e=0;e<te;e++){let t=P[e];L(t[0]+k*s,t[1]+k*s,t[2]+k*s)}}n.addGroup(e,r.length/3-e,0)}function ne(){let e=r.length/3,t=0;re(D,t),t+=D.length;for(let e=0,n=w.length;e<n;e++){let n=w[e];re(n,t),t+=n.length}n.addGroup(e,r.length/3-e,1)}function re(e,t){let n=e.length;for(;--n>=0;){let r=n,i=n-1;i<0&&(i=e.length-1);for(let e=0,n=s+p*2;e<n;e++){let n=k*e,a=k*(e+1);R(t+r+n,t+i+n,t+i+a,t+r+a)}}}function ie(e,t,n){a.push(e),a.push(t),a.push(n)}function L(e,t,i){B(e),B(t),B(i);let a=r.length/3,o=h.generateTopUV(n,r,a-3,a-2,a-1);ae(o[0]),ae(o[1]),ae(o[2])}function R(e,t,i,a){B(e),B(t),B(a),B(t),B(i),B(a);let o=r.length/3,s=h.generateSideWallUV(n,r,o-6,o-3,o-2,o-1);ae(s[0]),ae(s[1]),ae(s[3]),ae(s[1]),ae(s[2]),ae(s[3])}function B(e){r.push(a[e*3+0]),r.push(a[e*3+1]),r.push(a[e*3+2])}function ae(e){i.push(e.x),i.push(e.y)}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes,n=this.parameters.options;return Yi(t,n,e)}static fromJSON(t,n){let r=[];for(let e=0,i=t.shapes.length;e<i;e++){let i=n[t.shapes[e]];r.push(i)}let i=t.options.extrudePath;return i!==void 0&&(t.options.extrudePath=new oi[i.type]().fromJSON(i)),new e(r,t.options)}},Ji={generateTopUV:function(e,t,n,r,i){let a=t[n*3],o=t[n*3+1],s=t[r*3],c=t[r*3+1],l=t[i*3],u=t[i*3+1];return[new H(a,o),new H(s,c),new H(l,u)]},generateSideWallUV:function(e,t,n,r,i,a){let o=t[n*3],s=t[n*3+1],c=t[n*3+2],l=t[r*3],u=t[r*3+1],d=t[r*3+2],f=t[i*3],p=t[i*3+1],m=t[i*3+2],h=t[a*3],g=t[a*3+1],_=t[a*3+2];return Math.abs(s-u)<Math.abs(o-l)?[new H(o,1-c),new H(l,1-d),new H(f,1-m),new H(h,1-_)]:[new H(s,1-c),new H(u,1-d),new H(p,1-m),new H(g,1-_)]}};function Yi(e,t,n){if(n.shapes=[],Array.isArray(e))for(let t=0,r=e.length;t<r;t++){let r=e[t];n.shapes.push(r.uuid)}else n.shapes.push(e.uuid);return n.options=Object.assign({},t),t.extrudePath!==void 0&&(n.options.extrudePath=t.extrudePath.toJSON()),n}var Xi=class e extends Mr{constructor(e=1,t=0){let n=(1+Math.sqrt(5))/2,r=[-1,n,0,1,n,0,-1,-n,0,1,-n,0,0,-1,n,0,1,n,0,-1,-n,0,1,-n,n,0,-1,n,0,1,-n,0,-1,-n,0,1];super(r,[0,11,5,0,5,1,0,1,7,0,7,10,0,10,11,1,5,9,5,11,4,11,10,2,10,7,6,7,1,8,3,9,4,3,4,2,3,2,6,3,6,8,3,8,9,4,9,5,2,4,11,6,2,10,8,6,7,9,8,1],e,t),this.type=`IcosahedronGeometry`,this.parameters={radius:e,detail:t}}static fromJSON(t){return new e(t.radius,t.detail)}},Zi=class e extends xn{constructor(e=[new H(0,-.5),new H(.5,0),new H(0,.5)],t=12,n=0,r=Math.PI*2){super(),this.type=`LatheGeometry`,this.parameters={points:e,segments:t,phiStart:n,phiLength:r},t=Math.floor(t),r=V(r,0,Math.PI*2);let i=[],a=[],o=[],s=[],c=[],l=1/t,u=new U,d=new H,f=new U,p=new U,m=new U,h=0,g=0;for(let t=0;t<=e.length-1;t++)switch(t){case 0:h=e[t+1].x-e[t].x,g=e[t+1].y-e[t].y,f.x=g*1,f.y=-h,f.z=g*0,m.copy(f),f.normalize(),s.push(f.x,f.y,f.z);break;case e.length-1:m.normalize(),s.push(m.x,m.y,m.z);break;default:h=e[t+1].x-e[t].x,g=e[t+1].y-e[t].y,f.x=g*1,f.y=-h,f.z=g*0,p.copy(f),f.x+=m.x,f.y+=m.y,f.z+=m.z,f.normalize(),s.push(f.x,f.y,f.z),m.copy(p)}for(let i=0;i<=t;i++){let f=n+i*l*r,p=Math.sin(f),m=Math.cos(f);for(let n=0;n<=e.length-1;n++){u.x=e[n].x*p,u.y=e[n].y,u.z=e[n].x*m,a.push(u.x,u.y,u.z),d.x=i/t,d.y=n/(e.length-1),o.push(d.x,d.y);let r=s[3*n+0]*p,l=s[3*n+1],f=s[3*n+0]*m;c.push(r,l,f)}}for(let n=0;n<t;n++)for(let t=0;t<e.length-1;t++){let r=t+n*e.length,a=r,o=r+e.length,s=r+e.length+1,c=r+1;i.push(a,o,c),i.push(s,c,o)}this.setIndex(i),this.setAttribute(`position`,new sn(a,3)),this.setAttribute(`uv`,new sn(o,2)),this.setAttribute(`normal`,new sn(c,3))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.points,t.segments,t.phiStart,t.phiLength)}},Qi=class e extends xn{constructor(e=1,t=1,n=1,r=1){super(),this.type=`PlaneGeometry`,this.parameters={width:e,height:t,widthSegments:n,heightSegments:r};let i=e/2,a=t/2,o=Math.floor(n),s=Math.floor(r),c=o+1,l=s+1,u=e/o,d=t/s,f=[],p=[],m=[],h=[];for(let e=0;e<l;e++){let t=e*d-a;for(let n=0;n<c;n++){let r=n*u-i;p.push(r,-t,0),m.push(0,0,1),h.push(n/o),h.push(1-e/s)}}for(let e=0;e<s;e++)for(let t=0;t<o;t++){let n=t+c*e,r=t+c*(e+1),i=t+1+c*(e+1),a=t+1+c*e;f.push(n,r,a),f.push(r,i,a)}this.setIndex(f),this.setAttribute(`position`,new sn(p,3)),this.setAttribute(`normal`,new sn(m,3)),this.setAttribute(`uv`,new sn(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.width,t.height,t.widthSegments,t.heightSegments)}},$i=class e extends xn{constructor(e=new li([new H(0,.5),new H(-.5,-.5),new H(.5,-.5)]),t=12){super(),this.type=`ShapeGeometry`,this.parameters={shapes:e,curveSegments:t};let n=[],r=[],i=[],a=[],o=0,s=0;if(Array.isArray(e)===!1)c(e);else for(let t=0;t<e.length;t++)c(e[t]),this.addGroup(o,s,t),o+=s,s=0;this.setIndex(n),this.setAttribute(`position`,new sn(r,3)),this.setAttribute(`normal`,new sn(i,3)),this.setAttribute(`uv`,new sn(a,2));function c(e){let o=r.length/3,c=e.extractPoints(t),l=c.shape,u=c.holes;Wi.isClockWise(l)===!1&&(l=l.reverse());for(let e=0,t=u.length;e<t;e++){let t=u[e];Wi.isClockWise(t)===!0&&(u[e]=t.reverse())}let d=Wi.triangulateShape(l,u);for(let e=0,t=u.length;e<t;e++){let t=u[e];l=l.concat(t)}for(let e=0,t=l.length;e<t;e++){let t=l[e];r.push(t.x,t.y,0),i.push(0,0,1),a.push(t.x,t.y)}for(let e=0,t=d.length;e<t;e++){let t=d[e],r=t[0]+o,i=t[1]+o,a=t[2]+o;n.push(r,i,a),s+=3}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes;return ea(t,e)}static fromJSON(t,n){let r=[];for(let e=0,i=t.shapes.length;e<i;e++){let i=n[t.shapes[e]];r.push(i)}return new e(r,t.curveSegments)}};function ea(e,t){if(t.shapes=[],Array.isArray(e))for(let n=0,r=e.length;n<r;n++){let r=e[n];t.shapes.push(r.uuid)}else t.shapes.push(e.uuid);return t}var ta=class e extends xn{constructor(e=1,t=32,n=16,r=0,i=Math.PI*2,a=0,o=Math.PI){super(),this.type=`SphereGeometry`,this.parameters={radius:e,widthSegments:t,heightSegments:n,phiStart:r,phiLength:i,thetaStart:a,thetaLength:o},t=Math.max(3,Math.floor(t)),n=Math.max(2,Math.floor(n));let s=Math.min(a+o,Math.PI),c=0,l=[],u=new U,d=new U,f=[],p=[],m=[],h=[];for(let f=0;f<=n;f++){let g=[],_=f/n,v=a+_*o,y=e*Math.cos(v),b=Math.sqrt(e*e-y*y),x=0;f===0&&a===0?x=.5/t:f===n&&s===Math.PI&&(x=-.5/t);for(let e=0;e<=t;e++){let n=e/t,a=r+n*i;u.x=-b*Math.cos(a),u.y=y,u.z=b*Math.sin(a),p.push(u.x,u.y,u.z),d.copy(u).normalize(),m.push(d.x,d.y,d.z),h.push(n+x,1-_),g.push(c++)}l.push(g)}for(let e=0;e<n;e++)for(let r=0;r<t;r++){let t=l[e][r+1],i=l[e][r],o=l[e+1][r],c=l[e+1][r+1];(e!==0||a>0)&&f.push(t,i,c),(e!==n-1||s<Math.PI)&&f.push(i,o,c)}this.setIndex(f),this.setAttribute(`position`,new sn(p,3)),this.setAttribute(`normal`,new sn(m,3)),this.setAttribute(`uv`,new sn(h,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.radius,t.widthSegments,t.heightSegments,t.phiStart,t.phiLength,t.thetaStart,t.thetaLength)}},na=class e extends xn{constructor(e=1,t=.4,n=12,r=48,i=Math.PI*2,a=0,o=Math.PI*2){super(),this.type=`TorusGeometry`,this.parameters={radius:e,tube:t,radialSegments:n,tubularSegments:r,arc:i,thetaStart:a,thetaLength:o},n=Math.floor(n),r=Math.floor(r);let s=[],c=[],l=[],u=[],d=new U,f=new U,p=new U;for(let s=0;s<=n;s++){let m=a+s/n*o;for(let a=0;a<=r;a++){let o=a/r*i;f.x=(e+t*Math.cos(m))*Math.cos(o),f.y=(e+t*Math.cos(m))*Math.sin(o),f.z=t*Math.sin(m),c.push(f.x,f.y,f.z),d.x=e*Math.cos(o),d.y=e*Math.sin(o),p.subVectors(f,d).normalize(),l.push(p.x,p.y,p.z),u.push(a/r),u.push(s/n)}}for(let e=1;e<=n;e++)for(let t=1;t<=r;t++){let n=(r+1)*e+t-1,i=(r+1)*(e-1)+t-1,a=(r+1)*(e-1)+t,o=(r+1)*e+t;s.push(n,i,o),s.push(i,a,o)}this.setIndex(s),this.setAttribute(`position`,new sn(c,3)),this.setAttribute(`normal`,new sn(l,3)),this.setAttribute(`uv`,new sn(u,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(t){return new e(t.radius,t.tube,t.radialSegments,t.tubularSegments,t.arc,t.thetaStart,t.thetaLength)}};function ra(e){let t={};for(let n in e){t[n]={};for(let r in e[n]){let i=e[n][r];if(aa(i))i.isRenderTargetTexture?(R(`UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms().`),t[n][r]=null):t[n][r]=i.clone();else if(Array.isArray(i)){if(aa(i[0])){let e=[];for(let t=0,n=i.length;t<n;t++)e[t]=i[t].clone();t[n][r]=e}else t[n][r]=i.slice()}else t[n][r]=i}}return t}function ia(e){let t={};for(let n=0;n<e.length;n++){let r=ra(e[n]);for(let e in r)t[e]=r[e]}return t}function aa(e){return e&&(e.isColor||e.isMatrix3||e.isMatrix4||e.isVector2||e.isVector3||e.isVector4||e.isTexture||e.isQuaternion)}function oa(e){let t=[];for(let n=0;n<e.length;n++)t.push(e[n].clone());return t}function sa(e){let t=e.getRenderTarget();return t===null?e.outputColorSpace:t.isXRRenderTarget===!0?t.texture.colorSpace:Te.workingColorSpace}var ca={clone:ra,merge:ia},la=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,ua=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,da=class extends Dn{constructor(e){super(),this.isShaderMaterial=!0,this.type=`ShaderMaterial`,this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=la,this.fragmentShader=ua,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=ra(e.uniforms),this.uniformsGroups=oa(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.linewidth=e.linewidth,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this.defaultAttributeValues=Object.assign({},e.defaultAttributeValues),this.index0AttributeName=e.index0AttributeName,this.uniformsNeedUpdate=e.uniformsNeedUpdate,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let n in this.uniforms){let r=this.uniforms[n].value;r&&r.isTexture?t.uniforms[n]={type:`t`,value:r.toJSON(e).uuid}:r&&r.isColor?t.uniforms[n]={type:`c`,value:r.getHex()}:r&&r.isVector2?t.uniforms[n]={type:`v2`,value:r.toArray()}:r&&r.isVector3?t.uniforms[n]={type:`v3`,value:r.toArray()}:r&&r.isVector4?t.uniforms[n]={type:`v4`,value:r.toArray()}:r&&r.isMatrix3?t.uniforms[n]={type:`m3`,value:r.toArray()}:r&&r.isMatrix4?t.uniforms[n]={type:`m4`,value:r.toArray()}:t.uniforms[n]={value:r}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let n={};for(let e in this.extensions)this.extensions[e]===!0&&(n[e]=!0);return Object.keys(n).length>0&&(t.extensions=n),t}fromJSON(e,t){if(super.fromJSON(e,t),e.uniforms!==void 0)for(let n in e.uniforms){let r=e.uniforms[n];switch(this.uniforms[n]={},r.type){case`t`:this.uniforms[n].value=t[r.value]||null;break;case`c`:this.uniforms[n].value=new J().setHex(r.value);break;case`v2`:this.uniforms[n].value=new H().fromArray(r.value);break;case`v3`:this.uniforms[n].value=new U().fromArray(r.value);break;case`v4`:this.uniforms[n].value=new Fe().fromArray(r.value);break;case`m3`:this.uniforms[n].value=new W().fromArray(r.value);break;case`m4`:this.uniforms[n].value=new ze().fromArray(r.value);break;default:this.uniforms[n].value=r.value}}if(e.defines!==void 0&&(this.defines=e.defines),e.vertexShader!==void 0&&(this.vertexShader=e.vertexShader),e.fragmentShader!==void 0&&(this.fragmentShader=e.fragmentShader),e.glslVersion!==void 0&&(this.glslVersion=e.glslVersion),e.extensions!==void 0)for(let t in e.extensions)this.extensions[t]=e.extensions[t];return e.lights!==void 0&&(this.lights=e.lights),e.clipping!==void 0&&(this.clipping=e.clipping),this}},fa=class extends da{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type=`RawShaderMaterial`}},pa=class extends Dn{constructor(e){super(),this.isMeshStandardMaterial=!0,this.type=`MeshStandardMaterial`,this.defines={STANDARD:``},this.color=new J(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new J(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=0,this.normalScale=new H(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Je,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap=`round`,this.wireframeLinejoin=`round`,this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:``},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}},ma=class extends pa{constructor(e){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:``,PHYSICAL:``},this.type=`MeshPhysicalMaterial`,this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new H(1,1),this.clearcoatNormalMap=null,this.diffuseRoughnessMap=null,this.ior=1.5,this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessMinimum=100,this.iridescenceThicknessMaximum=400,this.iridescenceThicknessMap=null,this.sheenColor=new J(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new J(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new J(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._diffuseRoughness=0,this._dispersion=0,this._iridescence=0,this._retroreflectivity=0,this._sheen=0,this._transmission=0,this.setValues(e)}get anisotropy(){return this._anisotropy}set anisotropy(e){this._anisotropy>0!=e>0&&this.version++,this._anisotropy=e}get clearcoat(){return this._clearcoat}set clearcoat(e){this._clearcoat>0!=e>0&&this.version++,this._clearcoat=e}get diffuseRoughness(){return this._diffuseRoughness}set diffuseRoughness(e){this._diffuseRoughness>0!=e>0&&this.version++,this._diffuseRoughness=e}get iridescence(){return this._iridescence}set iridescence(e){this._iridescence>0!=e>0&&this.version++,this._iridescence=e}get dispersion(){return this._dispersion}set dispersion(e){this._dispersion>0!=e>0&&this.version++,this._dispersion=e}get reflectivity(){return V(2.5*(this.ior-1)/(this.ior+1),0,1)}set reflectivity(e){this.ior=(1+.4*e)/(1-.4*e)}get retroreflectivity(){return this._retroreflectivity}set retroreflectivity(e){this._retroreflectivity>0!=e>0&&this.version++,this._retroreflectivity=e}get sheen(){return this._sheen}set sheen(e){this._sheen>0!=e>0&&this.version++,this._sheen=e}get transmission(){return this._transmission}set transmission(e){this._transmission>0!=e>0&&this.version++,this._transmission=e}get iridescenceThicknessRange(){return B(`MeshPhysicalMaterial: The "iridescenceThicknessRange" property has been replaced by "iridescenceThicknessMinimum" and "iridescenceThicknessMaximum".`),[this.iridescenceThicknessMinimum,this.iridescenceThicknessMaximum]}set iridescenceThicknessRange(e){B(`MeshPhysicalMaterial: The "iridescenceThicknessRange" property has been replaced by "iridescenceThicknessMinimum" and "iridescenceThicknessMaximum".`),this.iridescenceThicknessMinimum=e[0],this.iridescenceThicknessMaximum=e[1]}copy(e){return super.copy(e),this.defines={STANDARD:``,PHYSICAL:``},this.anisotropy=e.anisotropy,this.anisotropyRotation=e.anisotropyRotation,this.anisotropyMap=e.anisotropyMap,this.clearcoat=e.clearcoat,this.clearcoatMap=e.clearcoatMap,this.clearcoatRoughness=e.clearcoatRoughness,this.clearcoatRoughnessMap=e.clearcoatRoughnessMap,this.clearcoatNormalMap=e.clearcoatNormalMap,this.clearcoatNormalScale.copy(e.clearcoatNormalScale),this.diffuseRoughness=e.diffuseRoughness,this.diffuseRoughnessMap=e.diffuseRoughnessMap,this.dispersion=e.dispersion,this.ior=e.ior,this.iridescence=e.iridescence,this.iridescenceMap=e.iridescenceMap,this.iridescenceIOR=e.iridescenceIOR,this.iridescenceThicknessMinimum=e.iridescenceThicknessMinimum,this.iridescenceThicknessMaximum=e.iridescenceThicknessMaximum,this.iridescenceThicknessMap=e.iridescenceThicknessMap,this.retroreflectivity=e.retroreflectivity,this.sheen=e.sheen,this.sheenColor.copy(e.sheenColor),this.sheenColorMap=e.sheenColorMap,this.sheenRoughness=e.sheenRoughness,this.sheenRoughnessMap=e.sheenRoughnessMap,this.transmission=e.transmission,this.transmissionMap=e.transmissionMap,this.thickness=e.thickness,this.thicknessMap=e.thicknessMap,this.attenuationDistance=e.attenuationDistance,this.attenuationColor.copy(e.attenuationColor),this.specularIntensity=e.specularIntensity,this.specularIntensityMap=e.specularIntensityMap,this.specularColor.copy(e.specularColor),this.specularColorMap=e.specularColorMap,this}},ha=class extends Dn{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type=`MeshDepthMaterial`,this.depthPacking=3200,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},ga=class extends Dn{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type=`MeshDistanceMaterial`,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}};function _a(e,t){return!e||e.constructor===t?e:typeof t.BYTES_PER_ELEMENT==`number`?new t(e):Array.prototype.slice.call(e)}function va(e){return e!==void 0&&e.inTangents!==void 0&&e.outTangents!==void 0}var ya=class{constructor(e,t,n,r){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=r===void 0?new t.constructor(n):r,this.sampleValues=t,this.valueSize=n,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,n=this._cachedIndex,r=t[n],i=t[n-1];validate_interval:{seek:{let a;linear_scan:{forward_scan:if(!(e<r)){for(let a=n+2;;){if(r===void 0){if(e<i)break forward_scan;return n=t.length,this._cachedIndex=n,this.copySampleValue_(n-1)}if(n===a)break;if(i=r,r=t[++n],e<r)break seek}a=t.length;break linear_scan}if(!(e>=i)){let o=t[1];e<o&&(n=2,i=o);for(let a=n-2;;){if(i===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(n===a)break;if(r=i,i=t[--n-1],e>=i)break seek}a=n,n=0;break linear_scan}break validate_interval}for(;n<a;){let r=n+a>>>1;e<t[r]?a=r:n=r+1}if(r=t[n],i=t[n-1],i===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(r===void 0)return n=t.length,this._cachedIndex=n,this.copySampleValue_(n-1)}this._cachedIndex=n,this.intervalChanged_(n,i,r)}return this.interpolate_(n,i,e,r)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,n=this.sampleValues,r=this.valueSize,i=e*r;for(let e=0;e!==r;++e)t[e]=n[i+e];return t}interpolate_(){throw Error(`THREE.Interpolant: Call to abstract method.`)}intervalChanged_(){}},ba=class extends ya{constructor(e,t,n,r){super(e,t,n,r),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:D,endingEnd:D}}intervalChanged_(e,t,n){let r=this.parameterPositions,i=e-2,a=e+1,o=r[i],s=r[a];if(o===void 0)switch(this.getSettings_().endingStart){case O:i=e,o=2*t-n;break;case k:i=r.length-2,o=t+r[i]-r[i+1];break;default:i=e,o=n}if(s===void 0)switch(this.getSettings_().endingEnd){case O:a=e,s=2*n-t;break;case k:a=1,s=n+r[1]-r[0];break;default:a=e-1,s=t}let c=(n-t)*.5,l=this.valueSize;this._weightPrev=c/(t-o),this._weightNext=c/(s-n),this._offsetPrev=i*l,this._offsetNext=a*l}interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=e*o,c=s-o,l=this._offsetPrev,u=this._offsetNext,d=this._weightPrev,f=this._weightNext,p=(n-t)/(r-t),m=p*p,h=m*p,g=-d*h+2*d*m-d*p,_=(1+d)*h+(-1.5-2*d)*m+(-.5+d)*p+1,v=(-1-f)*h+(1.5+f)*m+.5*p,y=f*h-f*m;for(let e=0;e!==o;++e)i[e]=g*a[l+e]+_*a[c+e]+v*a[s+e]+y*a[u+e];return i}},xa=class extends ya{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=e*o,c=s-o,l=(n-t)/(r-t),u=1-l;for(let e=0;e!==o;++e)i[e]=a[c+e]*u+a[s+e]*l;return i}},Sa=class extends ya{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e){return this.copySampleValue_(e-1)}},Ca=class extends ya{interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=e*o,c=s-o,l=this.inTangents,u=this.outTangents;if(!l||!u){let e=(n-t)/(r-t),l=1-e;for(let t=0;t!==o;++t)i[t]=a[c+t]*l+a[s+t]*e;return i}let d=o*2,f=e-1;for(let p=0;p!==o;++p){let o=a[c+p],m=a[s+p],h=f*d+p*2,g=u[h],_=u[h+1],v=e*d+p*2,y=l[v],b=l[v+1],x=Ea(n,t,g,y,r);i[p]=wa(x,o,_,b,m)}return i}};function wa(e,t,n,r,i){let a=1-e;return a*a*a*t+3*a*a*e*n+3*a*e*e*r+e*e*e*i}function Ta(e,t,n,r,i){let a=1-e;return 3*a*a*(n-t)+6*a*e*(r-n)+3*e*e*(i-r)}function Ea(e,t,n,r,i){let a=(e-t)/(i-t);for(let o=0;o<8;o++){let o=wa(a,t,n,r,i)-e;if(Math.abs(o)<1e-10)break;let s=Ta(a,t,n,r,i);if(Math.abs(s)<1e-10)break;a=Math.max(0,Math.min(1,a-o/s))}return a}var Da=class{constructor(e,t,n,r){if(e===void 0)throw Error(`THREE.KeyframeTrack: track name is undefined`);if(t===void 0||t.length===0)throw Error(`THREE.KeyframeTrack: no keyframes in track named `+e);this.name=e,this.times=_a(t,this.TimeBufferType),this.values=_a(n,this.ValueBufferType),this.setInterpolation(r||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,n;if(t.toJSON!==this.toJSON)n=t.toJSON(e);else{n={name:e.name,times:_a(e.times,Array),values:_a(e.values,Array)};let t=e.getInterpolation();t!==e.DefaultInterpolation&&(n.interpolation=t),va(e.settings)&&(n.settings={inTangents:_a(e.settings.inTangents,Array),outTangents:_a(e.settings.outTangents,Array)})}return n.type=e.ValueTypeName,n}InterpolantFactoryMethodDiscrete(e){return new Sa(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new xa(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new ba(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodBezier(e){let t=new Ca(this.times,this.values,this.getValueSize(),e);return this.settings&&(t.inTangents=this.settings.inTangents,t.outTangents=this.settings.outTangents),t}setInterpolation(e){let t;switch(e){case C:t=this.InterpolantFactoryMethodDiscrete;break;case w:t=this.InterpolantFactoryMethodLinear;break;case T:t=this.InterpolantFactoryMethodSmooth;break;case E:t=this.InterpolantFactoryMethodBezier}if(t===void 0){let t=`unsupported interpolation for `+this.ValueTypeName+` keyframe track named `+this.name;if(this.createInterpolant===void 0){if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw Error(t)}return R(`KeyframeTrack:`,t),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return C;case this.InterpolantFactoryMethodLinear:return w;case this.InterpolantFactoryMethodSmooth:return T;case this.InterpolantFactoryMethodBezier:return E}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let n=0,r=t.length;n!==r;++n)t[n]+=e;va(this.settings)&&(Oa(this.settings.inTangents,e),Oa(this.settings.outTangents,e))}return this}scale(e){if(e!==1){let t=this.times;for(let n=0,r=t.length;n!==r;++n)t[n]*=e;va(this.settings)&&(ka(this.settings.inTangents,e),ka(this.settings.outTangents,e))}return this}trim(e,t){let n=this.times,r=n.length,i=0,a=r-1;for(;i!==r&&n[i]<e;)++i;for(;a!==-1&&n[a]>t;)--a;if(++a,i!==0||a!==r){i>=a&&(a=Math.max(a,1),i=a-1);let e=this.getValueSize();this.times=n.slice(i,a),this.values=this.values.slice(i*e,a*e)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(z(`KeyframeTrack: Invalid value size in track.`,this),e=!1);let n=this.times,r=this.values,i=n.length;i===0&&(z(`KeyframeTrack: Track is empty.`,this),e=!1);let a=null;for(let t=0;t!==i;t++){let r=n[t];if(typeof r==`number`&&isNaN(r)){z(`KeyframeTrack: Time is not a valid number.`,this,t,r),e=!1;break}if(a!==null&&a>r){z(`KeyframeTrack: Out of order keys.`,this,t,r,a),e=!1;break}a=r}if(r!==void 0&&F(r))for(let t=0,n=r.length;t!==n;++t){let n=r[t];if(isNaN(n)){z(`KeyframeTrack: Value is not a valid number.`,this,t,n),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),n=this.getValueSize(),r=this.getInterpolation()===T,i=e.length-1,a=1;for(let o=1;o<i;++o){let i=!1,s=e[o];if(s!==e[o+1]&&(o!==1||s!==e[0])){if(r)i=!0;else{let e=o*n,r=e-n,a=e+n;for(let o=0;o!==n;++o){let n=t[e+o];if(n!==t[r+o]||n!==t[a+o]){i=!0;break}}}}if(i){if(o!==a){e[a]=e[o];let r=o*n,i=a*n;for(let e=0;e!==n;++e)t[i+e]=t[r+e]}++a}}if(i>0){e[a]=e[i];for(let e=i*n,r=a*n,o=0;o!==n;++o)t[r+o]=t[e+o];++a}return a===e.length?(this.times=e,this.values=t):(this.times=e.slice(0,a),this.values=t.slice(0,a*n)),this}clone(){let e=this.times.slice(),t=this.values.slice(),n=this.constructor,r=new n(this.name,e,t);return r.createInterpolant=this.createInterpolant,va(this.settings)&&(r.settings={inTangents:this.settings.inTangents.slice(),outTangents:this.settings.outTangents.slice()}),r}};function Oa(e,t){for(let n=0,r=e.length;n!==r;n+=2)e[n]+=t}function ka(e,t){for(let n=0,r=e.length;n!==r;n+=2)e[n]*=t}Da.prototype.ValueTypeName=``,Da.prototype.TimeBufferType=Float32Array,Da.prototype.ValueBufferType=Float32Array,Da.prototype.DefaultInterpolation=w;var Aa=class extends Da{constructor(e,t,n){super(e,t,n)}};Aa.prototype.ValueTypeName=`bool`,Aa.prototype.ValueBufferType=Array,Aa.prototype.DefaultInterpolation=C,Aa.prototype.InterpolantFactoryMethodLinear=void 0,Aa.prototype.InterpolantFactoryMethodSmooth=void 0;var ja=class extends Da{constructor(e,t,n,r){super(e,t,n,r)}};ja.prototype.ValueTypeName=`color`;var Ma=class extends Da{constructor(e,t,n,r){super(e,t,n,r)}};Ma.prototype.ValueTypeName=`number`;var Na=class extends ya{constructor(e,t,n,r){super(e,t,n,r)}interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=(n-t)/(r-t),c=e*o;for(let e=c+o;c!==e;c+=4)ve.slerpFlat(i,0,a,c-o,a,c,s);return i}},Pa=class extends Da{constructor(e,t,n,r){super(e,t,n,r)}InterpolantFactoryMethodLinear(e){return new Na(this.times,this.values,this.getValueSize(),e)}};Pa.prototype.ValueTypeName=`quaternion`,Pa.prototype.InterpolantFactoryMethodSmooth=void 0;var Fa=class extends Da{constructor(e,t,n){super(e,t,n)}};Fa.prototype.ValueTypeName=`string`,Fa.prototype.ValueBufferType=Array,Fa.prototype.DefaultInterpolation=C,Fa.prototype.InterpolantFactoryMethodLinear=void 0,Fa.prototype.InterpolantFactoryMethodSmooth=void 0;var Ia=class extends Da{constructor(e,t,n,r){super(e,t,n,r)}};Ia.prototype.ValueTypeName=`vector`;var La={enabled:!1,files:{},add:function(e,t){this.enabled!==!1&&(Ra(e)||(this.files[e]=t))},get:function(e){if(this.enabled!==!1&&!Ra(e))return this.files[e]},remove:function(e){delete this.files[e]},clear:function(){this.files={}}};function Ra(e){try{let t=e.slice(e.indexOf(`:`)+1);return new URL(t).protocol===`blob:`}catch{return!1}}var za=new class{constructor(e,t,n){let r=this,i=!1,a=0,o=0,s,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=n,this._abortController=null,this.itemStart=function(e){o++,i===!1&&r.onStart!==void 0&&r.onStart(e,a,o),i=!0},this.itemEnd=function(e){a++,r.onProgress!==void 0&&r.onProgress(e,a,o),a===o&&(i=!1,r.onLoad!==void 0&&r.onLoad())},this.itemError=function(e){r.onError!==void 0&&r.onError(e)},this.resolveURL=function(e){return e=e.normalize(`NFC`),s?s(e):e},this.setURLModifier=function(e){return s=e,this},this.addHandler=function(e,t){return c.push(e,t),this},this.removeHandler=function(e){let t=c.indexOf(e);return t!==-1&&c.splice(t,2),this},this.getHandler=function(e){for(let t=0,n=c.length;t<n;t+=2){let n=c[t],r=c[t+1];if(n.global&&(n.lastIndex=0),n.test(e))return r}return null},this.abort=function(){return this.abortController.abort(),this._abortController=null,this}}get abortController(){return this._abortController||=new AbortController,this._abortController}},Ba=class{constructor(e){this.manager=e===void 0?za:e,this.crossOrigin=`anonymous`,this.withCredentials=!1,this.path=``,this.resourcePath=``,this.requestHeader={},this.priority=`auto`,this.cache=`default`,typeof __THREE_DEVTOOLS__<`u`&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent(`observe`,{detail:this}))}load(){}loadAsync(e,t){let n=this;return new Promise(function(r,i){n.load(e,r,t,i)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}setPriority(e){return this.priority=e,this}setCache(e){return this.cache=e,this}abort(){return this}};Ba.DEFAULT_MATERIAL_NAME=`__DEFAULT`;var Va={},Ha=class extends Error{constructor(e,t){super(e),this.response=t}},Ua=class extends Ba{constructor(e){super(e),this.mimeType=``,this.responseType=``,this._abortController=new AbortController}load(e,t,n,r){e===void 0&&(e=``),this.path!==void 0&&(e=this.path+e),e=this.manager.resolveURL(e);let i=La.get(`file:${e}`);if(i!==void 0){this.manager.itemStart(e),setTimeout(()=>{t&&t(i),this.manager.itemEnd(e)},0);return}if(Va[e]!==void 0){Va[e].push({onLoad:t,onProgress:n,onError:r});return}Va[e]=[],Va[e].push({onLoad:t,onProgress:n,onError:r});let a=new Request(e,{headers:new Headers(this.requestHeader),credentials:this.withCredentials?`include`:`same-origin`,priority:this.priority,cache:this.cache,signal:typeof AbortSignal.any==`function`?AbortSignal.any([this._abortController.signal,this.manager.abortController.signal]):this._abortController.signal}),o=this.mimeType,s=this.responseType;fetch(a).then(t=>{if(t.status===200||t.status===0){if(t.status===0&&R(`FileLoader: HTTP Status 0 received.`),typeof ReadableStream>`u`||t.body===void 0||t.body.getReader===void 0)return t;let n=Va[e],r=t.body.getReader(),i=t.headers.get(`X-File-Size`)||t.headers.get(`Content-Length`),a=i?parseInt(i):0,o=a!==0,s=0,c=new ReadableStream({start(e){t();function t(){r.read().then(({done:r,value:i})=>{if(r)e.close();else{s+=i.byteLength;let r=new ProgressEvent(`progress`,{lengthComputable:o,loaded:s,total:a});for(let e=0,t=n.length;e<t;e++){let t=n[e];t.onProgress&&t.onProgress(r)}e.enqueue(i),t()}},t=>{e.error(t)})}}});return new Response(c)}throw new Ha(`fetch for "${t.url}" responded with ${t.status}: ${t.statusText}`,t)}).then(e=>{switch(s){case`arraybuffer`:return e.arrayBuffer();case`blob`:return e.blob();case`document`:return e.text().then(e=>new DOMParser().parseFromString(e,o));case`json`:return e.json();default:if(o===``)return e.text();{let t=/charset="?([^;"\s]*)"?/i.exec(o),n=t&&t[1]?t[1].toLowerCase():void 0,r=new TextDecoder(n);return e.arrayBuffer().then(e=>r.decode(e))}}}).then(t=>{La.add(`file:${e}`,t);let n=Va[e];delete Va[e];for(let e=0,r=n.length;e<r;e++){let r=n[e];r.onLoad&&r.onLoad(t)}}).catch(t=>{let n=Va[e];if(n===void 0)throw this.manager.itemError(e),t;delete Va[e];for(let e=0,r=n.length;e<r;e++){let r=n[e];r.onError&&r.onError(t)}this.manager.itemError(e)}).finally(()=>{this.manager.itemEnd(e)}),this.manager.itemStart(e)}setResponseType(e){return this.responseType=e,this}setMimeType(e){return this.mimeType=e,this}abort(){return this._abortController.abort(),this._abortController=new AbortController,this}},Wa=class extends pt{static registerNode(e){this.prototype._lightNode=e}constructor(e,t=1){super(),this.isLight=!0,this.type=`Light`,this.color=new J(e),this.intensity=t}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,t}},Ga=new ze,Ka=new U,qa=new U,Ja=class{constructor(e){this.camera=e,this.intensity=1,this.bias=0,this.biasNode=null,this.filterNode=null,this.shadowNode=null,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new H(512,512),this.mapType=s,this.map=null,this.mapPass=null,this.matrix=new ze,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new pr,this._frameExtents=new H(1,1),this._viewportCount=1,this._viewports=[new Fe(0,0,1,1)]}getViewportCount(){return this._viewportCount}getCamera(){return this.camera}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera;Ka.setFromMatrixPosition(e.matrixWorld),t.position.copy(Ka),qa.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(qa),t.updateMatrixWorld(),this._updateMatrix(t,this.matrix,this._frustum)}_updateMatrix(e,t,n,r){Ga.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),n.setFromProjectionMatrix(Ga,e.coordinateSystem,e.reversedDepth);let i=this._frameExtents,a=r?r.z/i.x:1,o=r?r.w/i.y:1,s=r?r.x/i.x:0,c=r?r.y/i.y:0;e.coordinateSystem===2001||e.reversedDepth?t.set(.5*a,0,0,.5*a+s,0,.5*o,0,.5*o+c,0,0,1,0,0,0,0,1):t.set(.5*a,0,0,.5*a+s,0,.5*o,0,.5*o+c,0,0,.5,.5,0,0,0,1),t.multiply(Ga)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.intensity=e.intensity,this.bias=e.bias,this.radius=e.radius,this.autoUpdate=e.autoUpdate,this.needsUpdate=e.needsUpdate,this.normalBias=e.normalBias,this.blurSamples=e.blurSamples,this.mapSize.copy(e.mapSize),this.mapType=e.mapType,this.biasNode=e.biasNode,this.filterNode=e.filterNode,this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return e.intensity=this.intensity,e.bias=this.bias,e.normalBias=this.normalBias,e.radius=this.radius,e.autoUpdate=this.autoUpdate,e.blurSamples=this.blurSamples,e.mapSize=this.mapSize.toArray(),e.mapType=this.mapType,e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}},Ya=new U,Xa=new ve,Za=new U,Qa=class extends pt{constructor(){super(),this.isCamera=!0,this.type=`Camera`,this.matrixWorldInverse=new ze,this.projectionMatrix=new ze,this.projectionMatrixInverse=new ze,this.coordinateSystem=P,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorld.decompose(Ya,Xa,Za),Za.x===1&&Za.y===1&&Za.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(Ya,Xa,Za.set(1,1,1)).invert()}updateWorldMatrix(e,t,n=!1){let r=super.updateWorldMatrix(e,t,n);return this.matrixWorld.decompose(Ya,Xa,Za),Za.x===1&&Za.y===1&&Za.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(Ya,Xa,Za.set(1,1,1)).invert(),r}clone(){return new this.constructor().copy(this)}},$a=new U,eo=new H,to=new H,no=class extends Qa{constructor(e=50,t=1,n=.1,r=2e3){super(),this.isPerspectiveCamera=!0,this.type=`PerspectiveCamera`,this.fov=e,this.zoom=1,this.near=n,this.far=r,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=ue*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(le*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return ue*2*Math.atan(Math.tan(le*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,n){$a.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set($a.x,$a.y).multiplyScalar(-e/$a.z),$a.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),n.set($a.x,$a.y).multiplyScalar(-e/$a.z)}getViewSize(e,t){return this.getViewBounds(e,eo,to),t.subVectors(to,eo)}setViewOffset(e,t,n,r,i,a){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=r,this.view.width=i,this.view.height=a,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(le*.5*this.fov)/this.zoom,n=2*t,r=this.aspect*n,i=-.5*r,a=this.view;if(this.view!==null&&this.view.enabled){let e=a.fullWidth,o=a.fullHeight;i+=a.offsetX*r/e,t-=a.offsetY*n/o,r*=a.width/e,n*=a.height/o}let o=this.filmOffset;o!==0&&(i+=e*o/this.getFilmWidth()),this.projectionMatrix.makePerspective(i,i+r,t,t-n,e,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},ro=class extends Qa{constructor(e=-1,t=1,n=1,r=-1,i=.1,a=2e3){super(),this.isOrthographicCamera=!0,this.type=`OrthographicCamera`,this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=n,this.bottom=r,this.near=i,this.far=a,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,n,r,i,a){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=n,this.view.offsetY=r,this.view.width=i,this.view.height=a,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),n=(this.right+this.left)/2,r=(this.top+this.bottom)/2,i=n-e,a=n+e,o=r+t,s=r-t;if(this.view!==null&&this.view.enabled){let e=(this.right-this.left)/this.view.fullWidth/this.zoom,t=(this.top-this.bottom)/this.view.fullHeight/this.zoom;i+=e*this.view.offsetX,a=i+e*this.view.width,o-=t*this.view.offsetY,s=o-t*this.view.height}this.projectionMatrix.makeOrthographic(i,a,o,s,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},io=class extends Ja{constructor(){super(new ro(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},ao=class extends Wa{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type=`DirectionalLight`,this.position.copy(pt.DEFAULT_UP),this.updateMatrix(),this.target=new pt,this.shadow=new io}dispose(){super.dispose(),this.shadow.dispose()}copy(e,t){return super.copy(e,t),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}toJSON(e){let t=super.toJSON(e);return t.object.shadow=this.shadow.toJSON(),t.object.target=this.target.uuid,t}},oo=-90,so=1,co=class extends pt{constructor(e,t,n){super(),this.type=`CubeCamera`,this.renderTarget=n,this.coordinateSystem=null,this.activeMipmapLevel=0;let r=new no(oo,so,e,t);r.layers=this.layers,this.add(r);let i=new no(oo,so,e,t);i.layers=this.layers,this.add(i);let a=new no(oo,so,e,t);a.layers=this.layers,this.add(a);let o=new no(oo,so,e,t);o.layers=this.layers,this.add(o);let s=new no(oo,so,e,t);s.layers=this.layers,this.add(s);let c=new no(oo,so,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[n,r,i,a,o,s]=t;for(let e of t)this.remove(e);if(e===2e3)n.up.set(0,1,0),n.lookAt(1,0,0),r.up.set(0,1,0),r.lookAt(-1,0,0),i.up.set(0,0,-1),i.lookAt(0,1,0),a.up.set(0,0,1),a.lookAt(0,-1,0),o.up.set(0,1,0),o.lookAt(0,0,1),s.up.set(0,1,0),s.lookAt(0,0,-1);else if(e===2001)n.up.set(0,-1,0),n.lookAt(-1,0,0),r.up.set(0,-1,0),r.lookAt(1,0,0),i.up.set(0,0,1),i.lookAt(0,1,0),a.up.set(0,0,-1),a.lookAt(0,-1,0),o.up.set(0,-1,0),o.lookAt(0,0,1),s.up.set(0,-1,0),s.lookAt(0,0,-1);else throw Error(`THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: `+e);for(let e of t)this.add(e),e.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:n,activeMipmapLevel:r}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[i,a,o,s,c,l]=this.children,u=e.getRenderTarget(),d=e.getActiveCubeFace(),f=e.getActiveMipmapLevel(),p=e.xr.enabled;e.xr.enabled=!1;let m=n.texture.mipmapsAutoUpdate;n.texture.mipmapsAutoUpdate=!1;let h=!1;h=e.isWebGLRenderer===!0?e.state.buffers.depth.getReversed():e.reversedDepthBuffer,e.setRenderTarget(n,0,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,i),e.setRenderTarget(n,1,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,a),e.setRenderTarget(n,2,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,o),e.setRenderTarget(n,3,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,s),e.setRenderTarget(n,4,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,c),n.texture.mipmapsAutoUpdate=m,e.setRenderTarget(n,5,r),h&&e.autoClear===!1&&e.clearDepth(),e.render(t,l),e.setRenderTarget(u,d,f),e.xr.enabled=p,n.texture.needsPMREMUpdate=!0}},lo=class extends no{constructor(e=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=e,this.perCameraFrustumCulled=!1}},uo=class{constructor(){this._previousTime=0,this._currentTime=0,this._startTime=performance.now(),this._delta=0,this._elapsed=0,this._timescale=1,this._document=null,this._pageVisibilityHandler=null}connect(e){this._document=e,e.hidden!==void 0&&(this._pageVisibilityHandler=fo.bind(this),e.addEventListener(`visibilitychange`,this._pageVisibilityHandler,!1))}disconnect(){this._pageVisibilityHandler!==null&&(this._document.removeEventListener(`visibilitychange`,this._pageVisibilityHandler),this._pageVisibilityHandler=null),this._document=null}getDelta(){return this._delta/1e3}getElapsed(){return this._elapsed/1e3}getTimescale(){return this._timescale}setTimescale(e){return this._timescale=e,this}reset(){return this._currentTime=performance.now()-this._startTime,this}dispose(){this.disconnect()}update(e){return this._pageVisibilityHandler!==null&&this._document.hidden===!0?this._delta=0:(this._previousTime=this._currentTime,this._currentTime=(e===void 0?performance.now():e)-this._startTime,this._delta=(this._currentTime-this._previousTime)*this._timescale,this._elapsed+=this._delta),this}};function fo(){this._document.hidden===!1&&this.reset()}var po=`\\[\\]\\.:\\/`,mo=RegExp(`[\\[\\]\\.:\\/]`,`g`),ho=`[^\\[\\]\\.:\\/]`,go=`[^`+po.replace(`\\.`,``)+`]`,_o=`((?:WC+[\\/:])*)`.replace(`WC`,ho),vo=`(WCOD+)?`.replace(`WCOD`,go),yo=`(?:\\.(WC+)(?:\\[(.+)\\])?)?`.replace(`WC`,ho),bo=`\\.(WC+)(?:\\[(.+)\\])?`.replace(`WC`,ho),xo=RegExp(`^`+_o+vo+yo+bo+`$`),So=[`material`,`materials`,`bones`,`map`],Co=[`__proto__`,`constructor`,`prototype`],wo=class{constructor(e,t,n){let r=n||To.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,r)}getValue(e,t){this.bind();let n=this._targetGroup.nCachedObjects_,r=this._bindings[n];r!==void 0&&r.getValue(e,t)}setValue(e,t){let n=this._bindings;for(let r=this._targetGroup.nCachedObjects_,i=n.length;r!==i;++r)n[r].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,n=e.length;t!==n;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,n=e.length;t!==n;++t)e[t].unbind()}},To=class e{constructor(t,n,r){this.path=n,this.parsedPath=r||e.parseTrackName(n),this.node=e.findNode(t,this.parsedPath.nodeName),this.rootNode=t,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(t,n,r){return t&&t.isAnimationObjectGroup?new e.Composite(t,n,r):new e(t,n,r)}static sanitizeNodeName(e){return e.replace(/\s/g,`_`).replace(mo,``)}static parseTrackName(e){let t=xo.exec(e);if(t===null)throw Error(`THREE.PropertyBinding: Cannot parse trackName: `+e);let n={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},r=n.nodeName&&n.nodeName.lastIndexOf(`.`);if(r!==void 0&&r!==-1){let e=n.nodeName.substring(r+1);So.indexOf(e)!==-1&&(n.nodeName=n.nodeName.substring(0,r),n.objectName=e)}if(n.propertyName===null||n.propertyName.length===0)throw Error(`THREE.PropertyBinding: can not parse propertyName from trackName: `+e);return n}static findNode(e,t){if(t===void 0||t===``||t===`.`||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let n=e.skeleton.getBoneByName(t);if(n!==void 0)return n}if(e.children){let n=function(e){for(let r=0;r<e.length;r++){let i=e[r];if(i.name===t||i.uuid===t)return i;let a=n(i.children);if(a)return a}return null},r=n(e.children);if(r)return r}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let n=this.resolvedProperty;for(let r=0,i=n.length;r!==i;++r)e[t++]=n[r]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let n=this.resolvedProperty;for(let r=0,i=n.length;r!==i;++r)n[r]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let n=this.resolvedProperty;for(let r=0,i=n.length;r!==i;++r)n[r]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let n=this.resolvedProperty;for(let r=0,i=n.length;r!==i;++r)n[r]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let t=this.node,n=this.parsedPath,r=n.objectName,i=n.propertyName,a=n.propertyIndex;if(t||(t=e.findNode(this.rootNode,n.nodeName),this.node=t),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!t){R(`PropertyBinding: No target node found for track: `+this.path+`.`);return}if(Co.includes(r)||Co.includes(n.objectIndex)||Co.includes(i)||Co.includes(a)){z(`PropertyBinding: Can not bind to unsafe property for track: `+this.path+`.`);return}if(r){let e=n.objectIndex;switch(r){case`materials`:if(!t.material){z(`PropertyBinding: Can not bind to material as node does not have a material.`,this);return}if(!t.material.materials){z(`PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.`,this);return}t=t.material.materials;break;case`bones`:if(!t.skeleton){z(`PropertyBinding: Can not bind to bones as node does not have a skeleton.`,this);return}t=t.skeleton.bones;for(let n=0;n<t.length;n++)if(t[n].name===e){e=n;break}break;case`map`:if(`map`in t){t=t.map;break}if(!t.material){z(`PropertyBinding: Can not bind to material as node does not have a material.`,this);return}if(!t.material.map){z(`PropertyBinding: Can not bind to material.map as node.material does not have a map.`,this);return}t=t.material.map;break;default:if(t[r]===void 0){z(`PropertyBinding: Can not bind to objectName of node undefined.`,this);return}t=t[r]}if(e!==void 0){if(t[e]===void 0){z(`PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.`,this,t);return}t=t[e]}}let o=t[i];if(o===void 0){let e=n.nodeName;z(`PropertyBinding: Trying to update property for track: `+e+`.`+i+` but it wasn't found.`,t);return}let s=this.Versioning.None;this.targetObject=t,t.isMaterial===!0?s=this.Versioning.NeedsUpdate:t.isObject3D===!0&&(s=this.Versioning.MatrixWorldNeedsUpdate);let c=this.BindingType.Direct;if(a!==void 0){if(i===`morphTargetInfluences`){if(!t.geometry){z(`PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.`,this);return}if(!t.geometry.morphAttributes){z(`PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.`,this);return}t.morphTargetDictionary[a]!==void 0&&(a=t.morphTargetDictionary[a])}if(o[a]===void 0){z(`PropertyBinding: Trying to update property index for track: `+this.path+` but it wasn't found.`,t);return}c=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=a}else o.fromArray!==void 0&&o.toArray!==void 0?(c=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(c=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=i;this.getValue=this.GetterByBindingType[c],this.setValue=this.SetterByBindingTypeAndVersioning[c][s]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};To.Composite=wo,To.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3},To.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2},To.prototype.GetterByBindingType=[To.prototype._getValue_direct,To.prototype._getValue_array,To.prototype._getValue_arrayElement,To.prototype._getValue_toArray],To.prototype.SetterByBindingTypeAndVersioning=[[To.prototype._setValue_direct,To.prototype._setValue_direct_setNeedsUpdate,To.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[To.prototype._setValue_array,To.prototype._setValue_array_setNeedsUpdate,To.prototype._setValue_array_setMatrixWorldNeedsUpdate],[To.prototype._setValue_arrayElement,To.prototype._setValue_arrayElement_setNeedsUpdate,To.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[To.prototype._setValue_fromArray,To.prototype._setValue_fromArray_setNeedsUpdate,To.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]],class{static{this.prototype.isMatrix2=!0}constructor(e,t,n,r){this.elements=[1,0,0,1],e!==void 0&&this.set(e,t,n,r)}identity(){return this.set(1,0,0,1),this}fromArray(e,t=0){for(let n=0;n<4;n++)this.elements[n]=e[n+t];return this}set(e,t,n,r){let i=this.elements;return i[0]=e,i[2]=t,i[1]=n,i[3]=r,this}};var Eo=new H,Do=class{constructor(e=new H(1/0,1/0),t=new H(-1/0,-1/0)){this.isBox2=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromPoints(e){this.makeEmpty();for(let t=0,n=e.length;t<n;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let n=Eo.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(n),this.max.copy(e).add(n),this}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=1/0,this.max.x=this.max.y=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y}getCenter(e){return this.isEmpty()?e.set(0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,Eo).distanceTo(e)}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}},Oo=class{constructor(){this.type=`ShapePath`,this.color=new J,this.subPaths=[],this.currentPath=null,this.userData={}}moveTo(e,t){return this.currentPath=new ci,this.subPaths.push(this.currentPath),this.currentPath.moveTo(e,t),this}lineTo(e,t){return this.currentPath.lineTo(e,t),this}quadraticCurveTo(e,t,n,r){return this.currentPath.quadraticCurveTo(e,t,n,r),this}bezierCurveTo(e,t,n,r,i,a){return this.currentPath.bezierCurveTo(e,t,n,r,i,a),this}splineThru(e){return this.currentPath.splineThru(e),this}toShapes(){function e(e,t){let n=!1,r=t.length;for(let i=0,a=r-1;i<r;a=i++){let r=t[i],o=t[a];r.y>e.y!=o.y>e.y&&e.x<(o.x-r.x)*(e.y-r.y)/(o.y-r.y)+r.x&&(n=!n)}return n}function t(t,n){let r=n.getCenter(new H);if(e(r,t))return r;let i=r.y,a=[],o=t.length;for(let e=0;e<o;e++){let n=t[e],r=t[(e+1)%o];if(n.y>i!=r.y>i){let e=n.x+(i-n.y)*(r.x-n.x)/(r.y-n.y);a.push(e)}}return a.length>1&&(a.sort((e,t)=>e-t),r.x=(a[0]+a[1])/2),r}let n=this.userData.style&&this.userData.style.fillRule||`nonzero`;n!==`nonzero`&&n!==`evenodd`&&(R(`Fill-rule "`+n+`" is not supported, falling back to "nonzero".`),n=`nonzero`);let r=n===`nonzero`?(e=>e!==0):(e=>!!(e&1)),i=[];for(let e of this.subPaths){let n=e.getPoints();if(n.length<3)continue;let r=Wi.area(n);if(r===0)continue;let a=new Do;for(let e=0;e<n.length;e++)a.expandByPoint(n[e]);i.push({subPath:e,points:n,boundingBox:a,interiorPoint:t(n,a),absArea:Math.abs(r),winding:r<0?-1:1,container:null,exclude:!1,role:null})}i.sort((e,t)=>t.absArea-e.absArea);for(let t=0;t<i.length;t++){let n=i[t],a=0;for(let r=t-1;r>=0;r--){let t=i[r];if(t.boundingBox.containsBox(n.boundingBox)&&e(n.interiorPoint,t.points)){n.container=t.exclude?t.container:t,a=t.winding,n.winding+=a;break}}r(n.winding)===r(a)&&(n.exclude=!0)}for(let e of i)e.exclude||(e.role=e.container===null||e.container.role===`hole`?`outer`:`hole`);let a=[],o=new Map;for(let e of i){if(e.exclude||e.role!==`outer`)continue;let t=new li;t.curves=e.subPath.curves,a.push(t),o.set(e,t)}for(let e of i){if(e.exclude||e.role!==`hole`)continue;let t=o.get(e.container);if(!t)continue;let n=new ci;n.curves=e.subPath.curves,t.holes.push(n)}return a}};function ko(e,t,n,r){let i=Ao(r);switch(n){case 1021:return e*t;case v:return e*t/i.components*i.byteLength;case y:return e*t/i.components*i.byteLength;case b:return e*t*2/i.components*i.byteLength;case x:return e*t*2/i.components*i.byteLength;case 1022:return e*t*3/i.components*i.byteLength;case h:return e*t*4/i.components*i.byteLength;case S:return e*t*4/i.components*i.byteLength;case 33776:case 33777:return Math.floor((e+3)/4)*Math.floor((t+3)/4)*8;case 33778:case 33779:return Math.floor((e+3)/4)*Math.floor((t+3)/4)*16;case 35841:case 35843:return Math.max(e,16)*Math.max(t,8)/4;case 35840:case 35842:return Math.max(e,8)*Math.max(t,8)/2;case 36196:case 37492:case 37488:case 37489:return Math.floor((e+3)/4)*Math.floor((t+3)/4)*8;case 37496:case 37490:case 37491:return Math.floor((e+3)/4)*Math.floor((t+3)/4)*16;case 37808:return Math.floor((e+3)/4)*Math.floor((t+3)/4)*16;case 37809:return Math.floor((e+4)/5)*Math.floor((t+3)/4)*16;case 37810:return Math.floor((e+4)/5)*Math.floor((t+4)/5)*16;case 37811:return Math.floor((e+5)/6)*Math.floor((t+4)/5)*16;case 37812:return Math.floor((e+5)/6)*Math.floor((t+5)/6)*16;case 37813:return Math.floor((e+7)/8)*Math.floor((t+4)/5)*16;case 37814:return Math.floor((e+7)/8)*Math.floor((t+5)/6)*16;case 37815:return Math.floor((e+7)/8)*Math.floor((t+7)/8)*16;case 37816:return Math.floor((e+9)/10)*Math.floor((t+4)/5)*16;case 37817:return Math.floor((e+9)/10)*Math.floor((t+5)/6)*16;case 37818:return Math.floor((e+9)/10)*Math.floor((t+7)/8)*16;case 37819:return Math.floor((e+9)/10)*Math.floor((t+9)/10)*16;case 37820:return Math.floor((e+11)/12)*Math.floor((t+9)/10)*16;case 37821:return Math.floor((e+11)/12)*Math.floor((t+11)/12)*16;case 36492:case 36494:case 36495:return Math.ceil(e/4)*Math.ceil(t/4)*16;case 36283:case 36284:return Math.ceil(e/4)*Math.ceil(t/4)*8;case 36285:case 36286:return Math.ceil(e/4)*Math.ceil(t/4)*16}throw Error(`Unable to determine texture byte length for ${n} format.`)}function Ao(e){switch(e){case s:case 1010:return{byteLength:1,components:1};case c:case 1011:case d:return{byteLength:2,components:1};case f:case p:return{byteLength:2,components:4};case l:case 1013:case u:return{byteLength:4,components:1};case 35902:case 35899:return{byteLength:4,components:3}}throw Error(`THREE.TextureUtils: Unknown texture type ${e}.`)}typeof __THREE_DEVTOOLS__<`u`&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent(`register`,{detail:{revision:`188`}})),typeof window<`u`&&(window.__THREE__?R(`WARNING: Multiple instances of Three.js being imported.`):window.__THREE__=`188`);function jo(){let e=null,t=!1,n=null,r=null;function i(t,a){r=e.requestAnimationFrame(i),n(t,a)}return{start:function(){t!==!0&&n!==null&&e!==null&&(r=e.requestAnimationFrame(i),t=!0)},stop:function(){e!==null&&e.cancelAnimationFrame(r),t=!1},setAnimationLoop:function(e){n=e},setContext:function(t){e=t}}}function Mo(e){let t=new WeakMap;function n(t,n){let r=t.array,i=t.usage,a=r.byteLength,o=e.createBuffer();e.bindBuffer(n,o),e.bufferData(n,r,i),t.onUploadCallback();let s;if(r instanceof Float32Array)s=e.FLOAT;else if(typeof Float16Array<`u`&&r instanceof Float16Array)s=e.HALF_FLOAT;else if(r instanceof Uint16Array)s=e.UNSIGNED_SHORT;else if(r instanceof Int16Array)s=e.SHORT;else if(r instanceof Uint32Array)s=e.UNSIGNED_INT;else if(r instanceof Int32Array)s=e.INT;else if(r instanceof Int8Array)s=e.BYTE;else if(r instanceof Uint8Array)s=e.UNSIGNED_BYTE;else if(r instanceof Uint8ClampedArray)s=e.UNSIGNED_BYTE;else throw Error(`THREE.WebGLAttributes: Unsupported buffer data format: `+r);return{buffer:o,type:s,bytesPerElement:r.BYTES_PER_ELEMENT,version:t.version,size:a}}function r(t,n,r){let a=n.array,o=n.updateRanges;if(e.bindBuffer(r,t),o.length===0)e.bufferSubData(r,0,a);else{o.sort(i);let t=0;for(let e=1;e<o.length;e++){let n=o[t],r=o[e];r.start<=n.start+n.count+1?n.count=Math.max(n.count,r.start+r.count-n.start):(++t,o[t]=r)}o.length=t+1;for(let t=0,n=o.length;t<n;t++){let n=o[t];e.bufferSubData(r,n.start*a.BYTES_PER_ELEMENT,a,n.start,n.count)}n.clearUpdateRanges()}n.onUploadCallback()}function i(e,t){return e.start-t.start}function a(e){return e.isInterleavedBufferAttribute&&(e=e.data),t.get(e)}function o(n){n.isInterleavedBufferAttribute&&(n=n.data);let r=t.get(n);r&&(e.deleteBuffer(r.buffer),t.delete(n))}function s(e,i){if(e.isInterleavedBufferAttribute&&(e=e.data),e.isGLBufferAttribute){let n=t.get(e);(!n||n.version<e.version)&&t.set(e,{buffer:e.buffer,type:e.type,bytesPerElement:e.elementSize,version:e.version});return}let a=t.get(e);if(a===void 0)t.set(e,n(e,i));else if(a.version<e.version){if(a.size!==e.array.byteLength)throw Error(`THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.`);r(a.buffer,e,i),a.version=e.version}}return{get:a,remove:o,update:s}}var No={alphahash_fragment:`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,alphahash_pars_fragment:`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,alphamap_fragment:`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,alphamap_pars_fragment:`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,alphatest_fragment:`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,alphatest_pars_fragment:`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,aomap_fragment:`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	#if defined( STANDARD )
		reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion( ambientOcclusion, material.diffuseContribution );
	#else
		reflectedLight.indirectDiffuse *= ambientOcclusion;
	#endif
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= computeSpecularOcclusion( saturate( dot( geometryClearcoatNormal, geometryViewDir ) ), ambientOcclusion, material.clearcoatRoughness );
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		float specularOcclusion = computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
		reflectedLight.indirectSpecular *= computeMultiBounceOcclusion( specularOcclusion, material.specularColorBlended );
	#endif
#endif`,aomap_pars_fragment:`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,batching_pars_vertex:`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`,batching_vertex:`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,begin_vertex:`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,beginnormal_vertex:`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,bsdfs:`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,iridescence_fragment:`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,bumpmap_pars_fragment:`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,clipping_planes_fragment:`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,clipping_planes_pars_fragment:`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,clipping_planes_pars_vertex:`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,clipping_planes_vertex:`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,color_fragment:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,color_pars_fragment:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,color_pars_vertex:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,color_vertex:`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`,common:`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,defaultnormal_vertex:`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`,displacementmap_pars_vertex:`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,displacementmap_vertex:`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,emissivemap_fragment:`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,emissivemap_pars_fragment:`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,colorspace_fragment:`gl_FragColor = linearToOutputTexel( gl_FragColor );`,colorspace_pars_fragment:`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,envmap_fragment:`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`,envmap_common_pars_fragment:`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	uniform samplerCube envMap;
	#ifdef ENVMAP_TYPE_PMREM
		float roughnessToMip( const in float roughness ) {
			float r = clamp( roughness, 0.0, 1.0 );
			return ENVMAP_MAX_LOD * r * ( 2.0 - r );
		}
	#endif
#endif`,envmap_pars_fragment:`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,envmap_pars_vertex:`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,envmap_physical_pars_fragment:`#ifdef USE_ANISOTROPY
	vec3 getAnisotropyBentNormal( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
		vec3 bentNormal = cross( bitangent, viewDir );
		bentNormal = normalize( cross( bentNormal, bitangent ) );
		return normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
	}
#endif
#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_RETROREFLECTION
		vec3 getIBLRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 retroVec = normalize( mix( viewDir, normal, pow4( roughness ) ) );
				retroVec = transformDirectionByInverseViewMatrix( retroVec, viewMatrix );
				vec4 envMapColor = textureLod( envMap, envMapRotation * retroVec, roughnessToMip( roughness ) );
				return envMapColor.rgb * envMapIntensity;
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_PMREM
				return getIBLRadiance( viewDir, getAnisotropyBentNormal( viewDir, normal, roughness, bitangent, anisotropy ), roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
		#ifdef USE_RETROREFLECTION
			vec3 getIBLAnisotropyRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
				#ifdef ENVMAP_TYPE_PMREM
					return getIBLRetroRadiance( viewDir, getAnisotropyBentNormal( viewDir, normal, roughness, bitangent, anisotropy ), roughness );
				#else
					return vec3( 0.0 );
				#endif
			}
		#endif
	#endif
#endif`,envmap_vertex:`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,fog_vertex:`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,fog_pars_vertex:`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,fog_fragment:`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,fog_pars_fragment:`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,gradientmap_pars_fragment:`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( textureLod( gradientMap, coord, 0.0 ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,lightmap_pars_fragment:`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,lights_lambert_fragment:`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,lights_lambert_pars_fragment:`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,lights_pars_begin:`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_SUN_LIGHTS > 0
	struct SunLight {
		vec3 direction;
		vec3 color;
	};
	uniform SunLight sunLights[ NUM_SUN_LIGHTS ];
	void getSunLightInfo( const in SunLight sunLight, out IncidentLight light ) {
		light.color = sunLight.color;
		light.direction = sunLight.direction;
		light.visible = true;
	}
#endif
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
	vec3 getHemisphereLightRadiance( const in HemisphereLight hemiLight, const in vec3 radianceVec, const in float roughness ) {
		float alpha = pow2( roughness );
		float t = 2.0 * alpha / ( 1.0 + alpha );
		float dotRL = dot( radianceVec, hemiLight.direction );
		float pixelHalfWidth = 0.5 * length( vec2( dFdx( dotRL ), dFdy( dotRL ) ) );
		float lobeWidth2 = pow2( t ) * ( 1.0 - pow2( dotRL ) );
		float upper = sqrt( pow2( dotRL + pixelHalfWidth ) + lobeWidth2 );
		float lower = sqrt( pow2( dotRL - pixelHalfWidth ) + lobeWidth2 );
		float hemiSpecularWeight = saturate( dotRL / max( upper + lower, 2e-4 ) + 0.5 );
		return mix( hemiLight.groundColor, hemiLight.skyColor, hemiSpecularWeight ) * RECIPROCAL_PI;
	}
#endif
vec3 getIndirectLightRadiance( const in vec3 lookupVec, const in vec3 lookupNormal, const in float roughness ) {
	vec3 radiance = getAmbientLightIrradiance( ambientLightColor ) * RECIPROCAL_PI;
	#if ( NUM_HEMI_LIGHTS > 0 )
		vec3 radianceVec = normalize( mix( lookupVec, lookupNormal, pow4( roughness ) ) );
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			radiance += getHemisphereLightRadiance( hemisphereLights[ i ], radianceVec, roughness );
		}
		#pragma unroll_loop_end
	#endif
	return radiance;
}
#include <lightprobes_pars_fragment>`,lights_toon_fragment:`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,lights_toon_pars_fragment:`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,lights_phong_fragment:`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,lights_phong_pars_fragment:`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,lights_physical_fragment:`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.045 );
material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef USE_DIFFUSE_ROUGHNESS
	float diffuseRoughnessFactor = diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		diffuseRoughnessFactor *= texture2D( diffuseRoughnessMap, vDiffuseRoughnessMapUv ).r;
	#endif
	material.diffuseRoughness = saturate( diffuseRoughnessFactor );
#endif
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.045 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_RETROREFLECTION
	material.retroreflectivity = retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,lights_physical_pars_fragment:`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	vec2 dfg;
	vec3 multiScatteringCompensation;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float diffuseRoughness;
	#endif
	#ifdef USE_RETROREFLECTION
		float retroreflectivity;
	#endif
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0Dielectric;
		vec3 iridescenceF0Metallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
#ifdef USE_DIFFUSE_ROUGHNESS
	const float EON_EPSILON = 1e-7;
	float FON_DirectionalAlbedo( const in float mu, const in float roughness, const in float A ) {
		float muComp = 1.0 - mu;
		float gOverPi = muComp * ( 0.0571085289 + muComp * ( 0.491881867 + muComp * ( - 0.332181442 + muComp * 0.0714429953 ) ) );
		return A * ( 1.0 + roughness * gOverPi );
	}
	vec3 BRDF_EON( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 diffuseColor, const in float roughness ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return BRDF_Lambert( rho );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float s = dot( lightDir, viewDir ) - dotNL * dotNV;
		float sOverT = ( s > 0.0 ) ? s / max( max( dotNL, dotNV ), EON_EPSILON ) : s;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		vec3 singleScatter = rho * RECIPROCAL_PI * A * ( 1.0 + roughness * sOverT );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		float albedoV = FON_DirectionalAlbedo( dotNV, roughness, A );
		float albedoL = FON_DirectionalAlbedo( dotNL, roughness, A );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		vec3 multiScatter = rhoMultiScatter * RECIPROCAL_PI
			* max( EON_EPSILON, 1.0 - albedoV )
			* max( EON_EPSILON, 1.0 - albedoL )
			/ max( EON_EPSILON, 1.0 - averageAlbedo );
		return singleScatter + multiScatter;
	}
	vec3 EON_DirectionalAlbedo( const in vec3 diffuseColor, const in float roughness, const in float dotNV ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return rho;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		float directionalAlbedo = FON_DirectionalAlbedo( dotNV, roughness, A );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		return rho * directionalAlbedo + rhoMultiScatter * ( 1.0 - directionalAlbedo );
	}
#endif
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = max( material.clearcoatRoughness, 0.045 );
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = max( material.roughness, 0.045 );
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float alphaT = max( material.alphaT, alpha );
		float V = V_GGX_SmithCorrelated_Anisotropic( alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = textureLod( dfgLUT, vec2( roughness, dotNV ), 0.0 ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec2 fab, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec2 fab, const in vec3 specularColor, const in float specularF90, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = textureLod( ltc_1, uv, 0.0 );
		vec4 t2 = textureLod( ltc_2, uv, 0.0 );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = textureLod( ltc_1, uvClearcoat, 0.0 );
			vec4 t2Clearcoat = textureLod( ltc_2, uvClearcoat, 0.0 );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
 
 		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
 
 		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
 		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );
 
 		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );
 
 		irradiance *= sheenEnergyComp;
 
 	#endif
	vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#ifdef USE_RETROREFLECTION
		vec3 retroViewDir = reflect( - geometryViewDir, geometryNormal );
		vec3 retroSpecularBRDF = BRDF_GGX( directLight.direction, retroViewDir, geometryNormal, material );
		specularBRDF = mix( specularBRDF, retroSpecularBRDF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	float dotVH = saturate( dot( geometryViewDir, halfDir ) );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, dotVH );
	#ifdef USE_RETROREFLECTION
		vec3 retroHalfDir = normalize( directLight.direction + retroViewDir );
		float dotRetroVH = saturate( dot( retroViewDir, retroHalfDir ) );
		vec3 retroF = F_Schlick( material.specularColor, material.specularF90, dotRetroVH );
		F = mix( F, retroF, saturate( material.retroreflectivity ) );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		vec3 diffuseBRDF = BRDF_EON( directLight.direction, geometryViewDir, geometryNormal, material.diffuseColor, material.diffuseRoughness ) * ( 1.0 - material.metalness );
	#else
		vec3 diffuseBRDF = BRDF_Lambert( material.diffuseContribution );
	#endif
	reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScattering, multiScattering );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScattering, multiScattering );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuseAlbedo = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness );
		vec3 diffuse = irradiance * RECIPROCAL_PI * diffuseAlbedo * ( 1.0 - singleScattering - multiScattering );
	#else
		vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );
	#endif
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		sheenSpecularIndirect += irradiance * material.sheenColor * sheenAlbedo * RECIPROCAL_PI;
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( material.dfg, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceF0Metallic, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 indirectSpecular = radiance * ( singleScattering + multiScattering );
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}
vec3 computeMultiBounceOcclusion( const in float visibility, const in vec3 albedo ) {
	vec3 a = 2.0404 * albedo - 0.3324;
	vec3 b = - 4.7951 * albedo + 0.6417;
	vec3 c = 2.7552 * albedo + 0.6903;
	return max( vec3( visibility ), ( ( visibility * a + b ) * visibility + c ) * visibility );
}`,lights_fragment_begin:`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
		material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
	}
#endif
#ifdef STANDARD
	float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
	material.dfg = textureLod( dfgLUT, vec2( material.roughness, dotNVms ), 0.0 ).rg;
	#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )
		float EssMs = material.dfg.x + material.dfg.y;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
	#endif
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
	SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHTS; i ++ ) {
		sunLight = sunLights[ i ];
		getSunLightInfo( sunLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SUN_LIGHT_SHADOWS )
		sunLightShadow = sunLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_LIGHT_PROBE_GRIDS > 0
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		int probeGrid = - 1;
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( isInsideLightProbeGrid( probeWorldPos, probeWorldNormal, probesMin[ i ], probesMax[ i ], probesResolution[ i ] ) ) probeGrid = UNROLLED_LOOP_INDEX;
		}
		#pragma unroll_loop_end
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( probeGrid == UNROLLED_LOOP_INDEX ) irradiance += getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal ) * probesIntensity[ i ];
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 radianceNormal = getAnisotropyBentNormal( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 radianceNormal = geometryNormal;
	#endif
	vec3 radiance = getIndirectLightRadiance( reflect( - geometryViewDir, radianceNormal ), radianceNormal, material.roughness );
	#ifdef USE_RETROREFLECTION
		radiance = mix( radiance, getIndirectLightRadiance( geometryViewDir, radianceNormal, material.roughness ), saturate( material.retroreflectivity ) );
	#endif
	vec3 clearcoatRadiance = vec3( 0.0 );
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIndirectLightRadiance( reflect( - geometryViewDir, geometryClearcoatNormal ), geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,lights_fragment_maps:`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			irradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 iblRadiance = getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_RETROREFLECTION
		#ifdef USE_ANISOTROPY
			vec3 retroIBLRadiance = getIBLAnisotropyRetroRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
		#else
			vec3 retroIBLRadiance = getIBLRetroRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif
		iblRadiance = mix( iblRadiance, retroIBLRadiance, saturate( material.retroreflectivity ) );
	#endif
	radiance += iblRadiance;
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,lights_fragment_end:`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,lightprobes_pars_fragment:`#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMax[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesResolution[ NUM_LIGHT_PROBE_GRIDS ];
uniform float probesIntensity[ NUM_LIGHT_PROBE_GRIDS ];
bool isInsideLightProbeGrid( vec3 worldPos, vec3 worldNormal, vec3 probesMin, vec3 probesMax, vec3 probesResolution ) {
	vec3 spacing = ( probesMax - probesMin ) / probesResolution;
	vec3 samplePos = worldPos + worldNormal * spacing * 0.5 * step( 1.5, probesResolution );
	vec3 margin = spacing * 0.01;
	return all( greaterThanEqual( samplePos, probesMin - margin ) ) && all( lessThanEqual( samplePos, probesMax + margin ) );
}
vec3 getLightProbeGridIrradiance( highp sampler3D probesSH, vec3 probesMin, vec3 probesMax, vec3 probesResolution, vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 probeSpacing = gridRange / res;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.5 / res, 1.0 - 0.5 / res );
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ), 0.0 );
	vec4 s1 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s2 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s3 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s4 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s5 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s6 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`,logdepthbuf_fragment:`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,logdepthbuf_pars_fragment:`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,logdepthbuf_pars_vertex:`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,logdepthbuf_vertex:`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,map_fragment:`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,map_pars_fragment:`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,map_particle_fragment:`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,map_particle_pars_fragment:`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,metalnessmap_fragment:`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,metalnessmap_pars_fragment:`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,morphinstance_vertex:`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,morphcolor_vertex:`#if defined( USE_MORPHCOLORS )
	#if defined( USE_COLOR_ALPHA )
		vColor *= morphTargetBaseInfluence;
	#elif defined( USE_COLOR )
		vColor.rgb *= morphTargetBaseInfluence;
	#endif
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor.rgb += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,morphnormal_vertex:`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,morphtarget_pars_vertex:`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,morphtarget_vertex:`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,normal_fragment_begin:`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,normal_fragment_maps:`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,normal_pars_fragment:`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,normal_pars_vertex:`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,normal_vertex:`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,normalmap_pars_fragment:`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,clearcoat_normal_fragment_begin:`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,clearcoat_normal_fragment_maps:`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,clearcoat_pars_fragment:`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,iridescence_pars_fragment:`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,opaque_fragment:`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,packing:`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER
	
		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	
	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`,premultiplied_alpha_fragment:`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,project_vertex:`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,dithering_fragment:`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,dithering_pars_fragment:`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,roughnessmap_fragment:`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,roughnessmap_pars_fragment:`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,shadowmap_pars_fragment:`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		#define SUN_LIGHT_CASCADES 2
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#else
			uniform sampler2D sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#endif
		uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
		struct SunLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				vec2 radius = shadowRadius * texelSize;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = textureLod( shadowMap, shadowCoord.xy, 0.0 ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif
				
				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = textureLod( shadowMap, shadowCoord.xy, 0.0 ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_SUN_LIGHT_SHADOWS > 0
		float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow sunLightShadow,
			int shadowIndex
		) {
			vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );
			float viewDepth = vSunShadowWorldPosition.w;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				vec4 cascade = sunShadowCascade[ cascadeOffset + i ];
				if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {
					float cascadeShadow = getShadow(
						shadowMap,
						sunLightShadow.shadowMapSize,
						sunLightShadow.shadowIntensity,
						sunLightShadow.shadowBias,
						sunLightShadow.shadowRadius,
						sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition
					);
					shadow = mix( cascadeShadow, shadow, smoothstep( cascade.z, cascade.y, viewDepth ) );
				}
			}
			return shadow;
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float lightDistance = length( lightToPosition );
			float depthRange = shadowCameraFar - shadowCameraNear;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float depthA = - shadowCameraNear / depthRange - shadowBias;
				float depthB = shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#else
				float depthA = shadowCameraFar / depthRange + shadowBias;
				float depthB = - shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			shadow = 0.0;
			for ( int i = 0; i < 5; i ++ ) {
				vec2 offset = vogelDiskSample( i, 5, phi );
				vec3 direction = bd3D + ( tangent * offset.x + bitangent * offset.y ) * texelSize;
				vec3 absDirection = abs( direction );
				float dp = depthA + depthB / max( max( absDirection.x, absDirection.y ), absDirection.z );
				shadow += texture( shadowMap, vec4( direction, dp ) );
			}
			shadow *= 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureLod( shadowMap, bd3D, 0.0 ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,shadowmap_pars_vertex:`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,shadowmap_vertex:`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_SUN_LIGHT_SHADOWS > 0
		vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );
		vSunShadowWorldNormal = shadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,shadowmask_pars_fragment:`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHT_SHADOWS; i ++ ) {
		sunLight = sunLightShadows[ i ];
		shadow *= receiveShadow ? getSunShadow( sunShadowMap[ i ], sunLight, UNROLLED_LOOP_INDEX ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,skinbase_vertex:`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,skinning_pars_vertex:`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,skinning_vertex:`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,skinnormal_vertex:`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,specularmap_fragment:`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,specularmap_pars_fragment:`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,tonemapping_fragment:`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,tonemapping_pars_fragment:`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,transmission_fragment:`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,transmission_pars_fragment:`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,uv_pars_fragment:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,uv_pars_vertex:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	uniform mat3 diffuseRoughnessMapTransform;
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,uv_vertex:`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	vDiffuseRoughnessMapUv = ( diffuseRoughnessMapTransform * vec3( DIFFUSE_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,worldpos_vertex:`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,background_vert:`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,background_frag:`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,backgroundCube_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,backgroundCube_frag:`uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <envmap_common_pars_fragment>
#ifndef ENVMAP_TYPE_PMREM
vec3 cubeDirection( int axis, float side, vec2 uv ) {
	vec3 d = vec3( 2.0 * uv - 1.0, side );
	return axis == 0 ? d.zxy : axis == 1 ? d.yzx : d;
}
vec4 sampleBlurred( vec3 direction ) {
	vec3 a = abs( direction );
	int axis = a.x > a.z && a.x > a.y ? 0 : a.z > a.y ? 2 : 1;
	vec3 d = direction / max( max( a.x, a.y ), a.z );
	float side = d[ axis ];
	vec2 uv = 0.5 * ( axis == 0 ? d.yz : axis == 1 ? d.zx : d.xy ) + 0.5;
	float size = float( textureSize( envMap, 0 ).x );
	vec2 p = uv * size - 0.5;
	vec2 i = floor( p );
	vec2 f = p - i;
	vec2 s1 = ( 1.0 + f * ( 3.0 + f * ( 3.0 - 2.0 * f ) ) ) / 6.0;
	vec2 s0 = 1.0 - s1;
	vec2 q = 1.0 - f;
	vec2 t0 = ( i + 0.5 - q * q * q / ( 6.0 * s0 ) ) / size;
	vec2 t1 = ( i + 1.5 + f * f * f / ( 6.0 * s1 ) ) / size;
	return mix(
		mix( textureCube( envMap, cubeDirection( axis, side, t0 ) ), textureCube( envMap, cubeDirection( axis, side, vec2( t1.x, t0.y ) ) ), s1.x ),
		mix( textureCube( envMap, cubeDirection( axis, side, vec2( t0.x, t1.y ) ) ), textureCube( envMap, cubeDirection( axis, side, t1 ) ), s1.x ),
		s1.y
	);
}
#endif
void main() {
	#ifdef ENVMAP_TYPE_PMREM
		vec4 texColor = textureLod( envMap, backgroundRotation * vWorldDirection, roughnessToMip( backgroundBlurriness ) );
	#else
		vec3 direction = backgroundRotation * vWorldDirection;
		vec4 texColor;
		if ( backgroundBlurriness > 0.0 ) {
			texColor = sampleBlurred( direction );
		} else {
			texColor = textureCube( envMap, direction );
		}
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,cube_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,cube_frag:`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,depth_vert:`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,depth_frag:`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,distance_vert:`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,distance_frag:`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,equirect_vert:`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,equirect_frag:`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,linedashed_vert:`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,linedashed_frag:`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,meshbasic_vert:`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,meshbasic_frag:`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshlambert_vert:`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshlambert_frag:`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshmatcap_vert:`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,meshmatcap_frag:`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshnormal_vert:`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,meshnormal_frag:`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,meshphong_vert:`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshphong_frag:`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshphysical_vert:`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,meshphysical_frag:`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DIFFUSE_ROUGHNESS
	uniform float diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		uniform sampler2D diffuseRoughnessMap;
	#endif
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_RETROREFLECTION
	uniform float retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
 
		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
 
 	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,meshtoon_vert:`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,meshtoon_frag:`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,points_vert:`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,points_frag:`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,shadow_vert:`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,shadow_frag:`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,sprite_vert:`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,sprite_frag:`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`},Po=class extends Le{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let n={width:e,height:e,depth:1},r=[n,n,n,n,n,n];this.texture=new Cr(r),this._setTextureOptions(t),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let n={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},r=new Or(5,5,5),i=new da({name:`CubemapFromEquirect`,uniforms:ra(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:1,blending:0});i.uniforms.tEquirect.value=t;let o=new Zn(r,i),s=t.minFilter;return t.minFilter===1008&&(t.minFilter=a),new co(1,10,this).update(e,o),t.minFilter=s,o.geometry.dispose(),o.material.dispose(),this}clear(e,t=!0,n=!0,r=!0){let i=e.getRenderTarget();for(let i=0;i<6;i++)e.setRenderTarget(this,i),e.clear(t,n,r);e.setRenderTarget(i)}},Fo=class{constructor(e,t){this._renderer=e,this._name=t,this._cubeCamera=new co(1,10,null),this._boxMesh=new Zn(new Or(5,5,5),null),this._cubemapMaterial=null,this._equirectMaterial=null}fromTexture(e,t){let n;return e.mapping===301||e.mapping===302?(this._cubemapMaterial===null&&(this._cubemapMaterial=zo(this._name)),n=this._cubemapMaterial,n.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):(this._equirectMaterial===null&&(this._equirectMaterial=Ro(this._name)),n=this._equirectMaterial),n.uniforms.envMap.value=e,this.render(t,0,n),t}render(e,t,n){let r=this._boxMesh,i=this._cubeCamera;r.material=n,i.renderTarget=e,i.activeMipmapLevel=t;let a=e.width>>t;e.viewport.set(0,0,a,a),i.update(this._renderer,r),e.viewport.set(0,0,e.width,e.height)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=zo(this._name),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Ro(this._name),this._compileMaterial(this._equirectMaterial))}dispose(){this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._boxMesh.geometry.dispose()}_compileMaterial(e){this._boxMesh.material=e,this._renderer.compile(this._boxMesh,this._cubeCamera.children[0])}};function Io(e,t,n){return new Po(e,{minFilter:o,generateMipmaps:t,type:d,colorSpace:ee,depthBuffer:n})}function Lo(e,t,n){return new da({name:e,uniforms:t,vertexShader:No.cube_vert,fragmentShader:n,side:1,blending:0,depthTest:!1,depthWrite:!1})}function Ro(e){return Lo(e+`EquirectangularToCubemap`,{envMap:{value:null}},`

		varying vec3 vWorldDirection;

		uniform sampler2D envMap;

		#include <common>

		void main() {

			// Average four subpixel samples to preserve small, bright features.
			vec3 direction = normalize( vWorldDirection );
			vec3 dx = dFdx( direction ) * 0.25;
			vec3 dy = dFdy( direction ) * 0.25;

			vec3 color = textureLod( envMap, equirectUv( normalize( direction - dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction - dx + dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx + dy ) ), 0.0 ).rgb;
			gl_FragColor = vec4( color * 0.25, 1.0 );

		}
	`)}function zo(e){return Lo(e+`CubemapToCubemap`,{envMap:{value:null},flipEnvMap:{value:-1}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float flipEnvMap;

		void main() {

			gl_FragColor = vec4( textureLod( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ), 0.0 ).rgb, 1.0 );

		}
	`)}var Bo=256,Vo=256,Ho=512,Uo=class{constructor(e){this._cubeMapGenerator=new Fo(e,`BackgroundBlur`),this._sourceTarget=null,this._blurMaterial=null}fromTexture(e,t,n=null){let r=t*9-1,i=(r<0?Math.max(r+1,0):2**r)/64,o=Math.min(Math.max(me(6/i),16),Bo),s=Math.min(2*o,Vo),c=2/s,l=2/o,u=Math.max(Math.sqrt(Math.max(i*i-l*l/3-c*c/6,0)),.25*l);n!==null&&n.width!==o&&(n.dispose(),n=null),n===null&&(n=Io(o,!1,!1),n.texture.minFilter=a);let d=this._getSourceTarget(e);this._blurMaterial===null&&(this._blurMaterial=Wo());let f=this._blurMaterial.uniforms;return f.envMap.value=d.texture,f.falloff.value=-.5/(u*u),f.level.value=Math.log2(d.width/s),f.sourceSize.value=s,f.radius.value=o>16?Math.ceil(4*u/c):0,this._cubeMapGenerator.render(n,0,this._blurMaterial),n}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._cubeMapGenerator.dispose()}_getSourceTarget(e){let t=e.image,n=e.mapping===301||e.mapping===302?t[0].width||t[0].image.width:t.width/8,r=Math.min(Math.max(me(n),Vo),Ho);return this._sourceTarget!==null&&this._sourceTarget.width!==r&&(this._sourceTarget.dispose(),this._sourceTarget=null),this._sourceTarget===null&&(this._sourceTarget=Io(r,!0,!1)),this._cubeMapGenerator.fromTexture(e,this._sourceTarget),this._sourceTarget}};function Wo(){return Lo(`BackgroundBlur`,{envMap:{value:null},falloff:{value:0},level:{value:0},sourceSize:{value:0},radius:{value:0}},`

		#include <common>

		uniform samplerCube envMap;
		uniform float falloff;
		uniform float level;
		uniform int sourceSize;
		uniform int radius;

		varying vec3 vWorldDirection;

		// The texels of a cube map get smaller towards the edges of a face.
		// Taps read a coarser level there, so that they do not skip texels.
		vec3 sampleSource( vec3 tap ) {

			vec3 a = abs( tap );

			float m = max( a.x, max( a.y, a.z ) );

			return textureLod( envMap, tap, m < 1.0 ? level - 2.0 * log2( m ) : level ).rgb;

		}

		void main() {

			vec3 direction = normalize( vWorldDirection );
			float spacing = 2.0 / float( sourceSize );
			vec3 color = vec3( 0.0 );
			float weightSum = 0.0;

			if ( radius > 0 ) {

				vec3 up = abs( direction.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
				vec3 tangent = normalize( cross( up, direction ) );
				vec3 bitangent = cross( direction, tangent );

				// Weight tangent-plane taps by angular Gaussian and solid angle.
				// Uniform bounds prevent loop unrolling.
				int radius2 = radius * radius;

				for ( int i = - radius; i <= radius; i ++ ) {

					int jMax = int( sqrt( float( radius2 - i * i ) + 0.5 ) );
					float ox = float( i ) * spacing;
					vec3 row = direction + ox * tangent;

					for ( int j = 0; j <= jMax; j ++ ) {

						float oy = float( j ) * spacing;
						float r2 = ox * ox + oy * oy;
						float theta = atan( sqrt( r2 ) );
						float invR = inversesqrt( 1.0 + r2 );
						float weight = exp( falloff * theta * theta ) * invR * invR * invR;
						vec3 dy = oy * bitangent;

						color += weight * sampleSource( row + dy );
						weightSum += weight;

						// Mirrored taps share Gaussian and solid angle weights.
						if ( j > 0 ) {

							color += weight * sampleSource( row - dy );
							weightSum += weight;

						}

					}

				}

			} else {

				// Wide blurs pair every texel of the source with its antipode.
				for ( int axis = 0; axis < 3; axis ++ ) {

					for ( int y = 0; y < sourceSize; y ++ ) {

						for ( int x = 0; x < sourceSize; x ++ ) {

							vec2 st = ( vec2( float( x ), float( y ) ) + 0.5 ) * spacing - 1.0;

							vec3 d = axis == 0 ? vec3( 1.0, st ) : axis == 1 ? vec3( st.x, 1.0, st.y ) : vec3( st, 1.0 );
							float r2 = dot( d, d );
							float solidAngle = inversesqrt( r2 * r2 * r2 );
							float theta = acos( clamp( dot( direction, d * inversesqrt( r2 ) ), - 1.0, 1.0 ) );
							float weight = exp( falloff * theta * theta ) * solidAngle;

							color += weight * textureLod( envMap, d, level ).rgb;
							weightSum += weight;

							theta = PI - theta;
							weight = exp( falloff * theta * theta ) * solidAngle;

							color += weight * textureLod( envMap, - d, level ).rgb;
							weightSum += weight;

						}

					}

				}

			}

			gl_FragColor = vec4( color / weightSum, 1.0 );

		}
	`)}var Y={common:{diffuse:{value:new J(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new W},alphaMap:{value:null},alphaMapTransform:{value:new W},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new W}},envmap:{envMap:{value:null},envMapRotation:{value:new W},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new W}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new W}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new W},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new W},normalScale:{value:new H(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new W},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new W}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new W}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new W}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new J(16777215)}},lights:{ambientLightColor:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:[]},probesMin:{value:[]},probesMax:{value:[]},probesResolution:{value:[]},probesIntensity:{value:[]}},points:{diffuse:{value:new J(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new W},alphaTest:{value:0},uvTransform:{value:new W}},sprite:{diffuse:{value:new J(16777215)},opacity:{value:1},center:{value:new H(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new W},alphaMap:{value:null},alphaMapTransform:{value:new W},alphaTest:{value:0}}},Go={basic:{uniforms:ia([Y.common,Y.specularmap,Y.envmap,Y.aomap,Y.lightmap,Y.fog]),vertexShader:No.meshbasic_vert,fragmentShader:No.meshbasic_frag},lambert:{uniforms:ia([Y.common,Y.specularmap,Y.envmap,Y.aomap,Y.lightmap,Y.emissivemap,Y.bumpmap,Y.normalmap,Y.displacementmap,Y.fog,Y.lights,{emissive:{value:new J(0)},envMapIntensity:{value:1}}]),vertexShader:No.meshlambert_vert,fragmentShader:No.meshlambert_frag},phong:{uniforms:ia([Y.common,Y.specularmap,Y.envmap,Y.aomap,Y.lightmap,Y.emissivemap,Y.bumpmap,Y.normalmap,Y.displacementmap,Y.fog,Y.lights,{emissive:{value:new J(0)},specular:{value:new J(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:No.meshphong_vert,fragmentShader:No.meshphong_frag},standard:{uniforms:ia([Y.common,Y.envmap,Y.aomap,Y.lightmap,Y.emissivemap,Y.bumpmap,Y.normalmap,Y.displacementmap,Y.roughnessmap,Y.metalnessmap,Y.fog,Y.lights,{emissive:{value:new J(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:No.meshphysical_vert,fragmentShader:No.meshphysical_frag},toon:{uniforms:ia([Y.common,Y.aomap,Y.lightmap,Y.emissivemap,Y.bumpmap,Y.normalmap,Y.displacementmap,Y.gradientmap,Y.fog,Y.lights,{emissive:{value:new J(0)}}]),vertexShader:No.meshtoon_vert,fragmentShader:No.meshtoon_frag},matcap:{uniforms:ia([Y.common,Y.bumpmap,Y.normalmap,Y.displacementmap,Y.fog,{matcap:{value:null}}]),vertexShader:No.meshmatcap_vert,fragmentShader:No.meshmatcap_frag},points:{uniforms:ia([Y.points,Y.fog]),vertexShader:No.points_vert,fragmentShader:No.points_frag},dashed:{uniforms:ia([Y.common,Y.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:No.linedashed_vert,fragmentShader:No.linedashed_frag},depth:{uniforms:ia([Y.common,Y.displacementmap]),vertexShader:No.depth_vert,fragmentShader:No.depth_frag},normal:{uniforms:ia([Y.common,Y.bumpmap,Y.normalmap,Y.displacementmap,{opacity:{value:1}}]),vertexShader:No.meshnormal_vert,fragmentShader:No.meshnormal_frag},sprite:{uniforms:ia([Y.sprite,Y.fog]),vertexShader:No.sprite_vert,fragmentShader:No.sprite_frag},background:{uniforms:{uvTransform:{value:new W},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:No.background_vert,fragmentShader:No.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new W}},vertexShader:No.backgroundCube_vert,fragmentShader:No.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:No.cube_vert,fragmentShader:No.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:No.equirect_vert,fragmentShader:No.equirect_frag},distance:{uniforms:ia([Y.common,Y.displacementmap,{referencePosition:{value:new U},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:No.distance_vert,fragmentShader:No.distance_frag},shadow:{uniforms:ia([Y.lights,Y.fog,{color:{value:new J(0)},opacity:{value:1}}]),vertexShader:No.shadow_vert,fragmentShader:No.shadow_frag}};Go.physical={uniforms:ia([Go.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new W},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new W},clearcoatNormalScale:{value:new H(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new W},diffuseRoughness:{value:0},diffuseRoughnessMap:{value:null},diffuseRoughnessMapTransform:{value:new W},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new W},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new W},sheen:{value:0},sheenColor:{value:new J(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new W},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new W},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new W},transmissionSamplerSize:{value:new H},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new W},attenuationDistance:{value:0},attenuationColor:{value:new J(0)},specularColor:{value:new J(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new W},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new W},anisotropyVector:{value:new H},anisotropyMap:{value:null},anisotropyMapTransform:{value:new W}}]),vertexShader:No.meshphysical_vert,fragmentShader:No.meshphysical_frag};var Ko={r:0,b:0,g:0},qo=new ze,Jo=new W;Jo.set(-1,0,0,0,1,0,0,0,1);function Yo(e,t,n,r,i,a){let o=new J(0),s=i===!0?0:1,c,l,u=null,d=0,f=null,p=new WeakMap,m=null;function h(e){let n=e.isScene===!0?e.background:null;if(n&&n.isTexture){let r=n.mapping;n=(r===301||r===302||r===303||r===304)&&e.backgroundBlurriness>0&&n.isPMREMTexture===!1?g(e):t.get(n)}return n}function g(t){let n=t.background,r=p.get(t);r===void 0&&(r={texture:null,version:0,blurriness:0,renderTarget:null,onTextureDispose:function(){r.texture.removeEventListener(`dispose`,r.onTextureDispose),r.texture=null,r.renderTarget.dispose(),r.renderTarget=null}},p.set(t,r));let i=t.backgroundBlurriness;if(r.texture!==n||r.version!==n.pmremVersion||r.blurriness!==i){let t=n.image;if(!(t&&(n.isCubeTexture===!0?t.length===6&&t.includes(void 0)===!1:t.height>0)))return null;m===null&&(m=new Uo(e)),r.renderTarget=m.fromTexture(n,i,r.renderTarget),r.texture!==n&&(r.texture!==null&&r.texture.removeEventListener(`dispose`,r.onTextureDispose),n.addEventListener(`dispose`,r.onTextureDispose),r.texture=n),r.version=n.pmremVersion,r.blurriness=i}return r.renderTarget.texture}function _(t){let r=!1,i=h(t);i===null?y(o,s):i&&i.isColor&&(y(i,1),r=!0);let c=e.xr.getEnvironmentBlendMode();c===`additive`?n.buffers.color.setClear(0,0,0,1,a):c===`alpha-blend`&&n.buffers.color.setClear(0,0,0,0,a),(e.autoClear||r)&&(n.buffers.depth.setTest(!0),n.buffers.depth.setMask(!0),n.buffers.color.setMask(!0),e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil))}function v(t,n){let i=h(n);i&&i.isCubeTexture?(l===void 0&&(l=new Zn(new Or(1,1,1),new da({name:`BackgroundCubeMaterial`,uniforms:ra(Go.backgroundCube.uniforms),vertexShader:Go.backgroundCube.vertexShader,fragmentShader:Go.backgroundCube.fragmentShader,side:1,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),l.geometry.deleteAttribute(`normal`),l.geometry.deleteAttribute(`uv`),l.onBeforeRender=function(e,t,n){this.matrixWorld.copyPosition(n.matrixWorld)},Object.defineProperty(l.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),r.update(l)),l.material.uniforms.envMap.value=i,l.material.uniforms.backgroundBlurriness.value=n.backgroundBlurriness,l.material.uniforms.backgroundIntensity.value=n.backgroundIntensity,l.material.uniforms.backgroundRotation.value.setFromMatrix4(qo.makeRotationFromEuler(n.backgroundRotation)).transpose(),i.isRenderTargetTexture===!1&&l.material.uniforms.backgroundRotation.value.premultiply(Jo),l.material.toneMapped=Te.getTransfer(i.colorSpace)!==M,(u!==i||d!==i.version||f!==e.toneMapping)&&(l.material.needsUpdate=!0,u=i,d=i.version,f=e.toneMapping),l.layers.enableAll(),t.unshift(l,l.geometry,l.material,0,0,null)):i&&i.isTexture&&(c===void 0&&(c=new Zn(new Qi(2,2),new da({name:`BackgroundMaterial`,uniforms:ra(Go.background.uniforms),vertexShader:Go.background.vertexShader,fragmentShader:Go.background.fragmentShader,side:0,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute(`normal`),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),r.update(c)),c.material.uniforms.t2D.value=i,c.material.uniforms.backgroundIntensity.value=n.backgroundIntensity,c.material.toneMapped=Te.getTransfer(i.colorSpace)!==M,i.matrixAutoUpdate===!0&&i.updateMatrix(),c.material.uniforms.uvTransform.value.copy(i.matrix),(u!==i||d!==i.version||f!==e.toneMapping)&&(c.material.needsUpdate=!0,u=i,d=i.version,f=e.toneMapping),c.layers.enableAll(),t.unshift(c,c.geometry,c.material,0,0,null))}function y(t,r){t.getRGB(Ko,sa(e)),n.buffers.color.setClear(Ko.r,Ko.g,Ko.b,r,a)}function b(){l!==void 0&&(l.geometry.dispose(),l.material.dispose(),l=void 0),c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0),p=new WeakMap,m!==null&&(m.dispose(),m=null)}return{getClearColor:function(){return o},setClearColor:function(e,t=1){o.set(e),s=t,y(o,s)},getClearAlpha:function(){return s},setClearAlpha:function(e){s=e,y(o,s)},render:_,addToRenderList:v,dispose:b}}function Xo(e,t){let n=e.getParameter(e.MAX_VERTEX_ATTRIBS),r={},i=f(null),a=i,o=!1;function s(n,r,i,s,c){let u=!1,f=d(n,s,i,r);a!==f&&(a=f,l(a.object)),u=p(n,s,i,c),u&&m(n,s,i,c),c!==null&&t.update(c,e.ELEMENT_ARRAY_BUFFER),(u||o)&&(o=!1,b(n,r,i,s),c!==null&&e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,t.get(c).buffer))}function c(){return e.createVertexArray()}function l(t){return e.bindVertexArray(t)}function u(t){return e.deleteVertexArray(t)}function d(e,t,n,i){let a=i.wireframe===!0,o=r[t.id];o===void 0&&(o={},r[t.id]=o);let s=e.isInstancedMesh===!0?e.id:0,l=o[s];l===void 0&&(l={},o[s]=l);let u=l[n.id];u===void 0&&(u={},l[n.id]=u);let d=u[a];return d===void 0&&(d=f(c()),u[a]=d),d}function f(e){let t=[],r=[],i=[];for(let e=0;e<n;e++)t[e]=0,r[e]=0,i[e]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:t,enabledAttributes:r,attributeDivisors:i,object:e,attributes:{},index:null}}function p(e,t,n,r){let i=a.attributes,o=t.attributes,s=0,c=n.getAttributes();for(let t in c)if(c[t].location>=0){let n=i[t],r=o[t];if(r===void 0&&(t===`instanceMatrix`&&e.instanceMatrix&&(r=e.instanceMatrix),t===`instanceColor`&&e.instanceColor&&(r=e.instanceColor)),n===void 0||n.attribute!==r||r&&n.data!==r.data)return!0;s++}return a.attributesNum!==s||a.index!==r}function m(e,t,n,r){let i={},o=t.attributes,s=0,c=n.getAttributes();for(let t in c)if(c[t].location>=0){let n=o[t];n===void 0&&(t===`instanceMatrix`&&e.instanceMatrix&&(n=e.instanceMatrix),t===`instanceColor`&&e.instanceColor&&(n=e.instanceColor));let r={};r.attribute=n,n&&n.data&&(r.data=n.data),i[t]=r,s++}a.attributes=i,a.attributesNum=s,a.index=r}function h(){let e=a.newAttributes;for(let t=0,n=e.length;t<n;t++)e[t]=0}function g(e){_(e,0)}function _(t,n){let r=a.newAttributes,i=a.enabledAttributes,o=a.attributeDivisors;r[t]=1,i[t]===0&&(e.enableVertexAttribArray(t),i[t]=1),o[t]!==n&&(e.vertexAttribDivisor(t,n),o[t]=n)}function v(){let t=a.newAttributes,n=a.enabledAttributes;for(let r=0,i=n.length;r<i;r++)n[r]!==t[r]&&(e.disableVertexAttribArray(r),n[r]=0)}function y(t,n,r,i,a,o,s){s===!0?e.vertexAttribIPointer(t,n,r,a,o):e.vertexAttribPointer(t,n,r,i,a,o)}function b(n,r,i,a){h();let o=a.attributes,s=i.getAttributes(),c=r.defaultAttributeValues;for(let r in s){let i=s[r];if(i.location>=0){let s=o[r];if(s===void 0&&(r===`instanceMatrix`&&n.instanceMatrix&&(s=n.instanceMatrix),r===`instanceColor`&&n.instanceColor&&(s=n.instanceColor)),s!==void 0){let r=s.normalized,o=s.itemSize,c=t.get(s);if(c===void 0)continue;let l=c.buffer,u=c.type,d=c.bytesPerElement,f=u===e.INT||u===e.UNSIGNED_INT||s.gpuType===1013;if(s.isInterleavedBufferAttribute){let t=s.data,c=t.isInterleavedBuffer===!0?t.stride:t.itemSize,p=s.offset;if(t.isInstancedInterleavedBuffer||t.isInstancedBufferAttribute){for(let e=0;e<i.locationSize;e++)_(i.location+e,t.meshPerAttribute);n.isInstancedMesh!==!0&&a._maxInstanceCount===void 0&&(a._maxInstanceCount=t.meshPerAttribute*t.count)}else for(let e=0;e<i.locationSize;e++)g(i.location+e);e.bindBuffer(e.ARRAY_BUFFER,l);for(let e=0;e<i.locationSize;e++)y(i.location+e,o/i.locationSize,u,r,c*d,(p+o/i.locationSize*e)*d,f)}else{if(s.isInstancedBufferAttribute){for(let e=0;e<i.locationSize;e++)_(i.location+e,s.meshPerAttribute);n.isInstancedMesh!==!0&&a._maxInstanceCount===void 0&&(a._maxInstanceCount=s.meshPerAttribute*s.count)}else for(let e=0;e<i.locationSize;e++)g(i.location+e);e.bindBuffer(e.ARRAY_BUFFER,l);for(let e=0;e<i.locationSize;e++)y(i.location+e,o/i.locationSize,u,r,o*d,o/i.locationSize*e*d,f)}}else if(c!==void 0){let t=c[r];if(t!==void 0)switch(t.length){case 2:e.vertexAttrib2fv(i.location,t);break;case 3:e.vertexAttrib3fv(i.location,t);break;case 4:e.vertexAttrib4fv(i.location,t);break;default:e.vertexAttrib1fv(i.location,t)}}}}v()}function x(){T();for(let e in r){let t=r[e];for(let e in t){let n=t[e];for(let e in n){let t=n[e];for(let e in t)u(t[e].object),delete t[e];delete n[e]}}delete r[e]}}function S(e){if(r[e.id]===void 0)return;let t=r[e.id];for(let e in t){let n=t[e];for(let e in n){let t=n[e];for(let e in t)u(t[e].object),delete t[e];delete n[e]}}delete r[e.id]}function C(e){for(let t in r){let n=r[t];for(let t in n){let r=n[t];if(r[e.id]===void 0)continue;let i=r[e.id];for(let e in i)u(i[e].object),delete i[e];delete r[e.id]}}}function w(e){for(let t in r){let n=r[t],i=e.isInstancedMesh===!0?e.id:0,a=n[i];if(a!==void 0){for(let e in a){let t=a[e];for(let e in t)u(t[e].object),delete t[e];delete a[e]}delete n[i],Object.keys(n).length===0&&delete r[t]}}}function T(){E(),o=!0,a!==i&&(a=i,l(a.object))}function E(){i.geometry=null,i.program=null,i.wireframe=!1}return{setup:s,reset:T,resetDefaultState:E,dispose:x,releaseStatesOfGeometry:S,releaseStatesOfObject:w,releaseStatesOfProgram:C,initAttributes:h,enableAttribute:g,disableUnusedAttributes:v}}function Zo(e,t,n){let r;function i(e){r=e}function a(t,i){e.drawArrays(r,t,i),n.update(i,r,1)}function o(t,i,a){a!==0&&(e.drawArraysInstanced(r,t,i,a),n.update(i,r,a))}function s(e,i,a){if(a===0)return;t.get(`WEBGL_multi_draw`).multiDrawArraysWEBGL(r,e,0,i,0,a);let o=0;for(let e=0;e<a;e++)o+=i[e];n.update(o,r,1)}this.setMode=i,this.render=a,this.renderInstances=o,this.renderMultiDraw=s}function Qo(e,t,n,r){let i;function a(){if(i!==void 0)return i;if(t.has(`EXT_texture_filter_anisotropic`)===!0){let n=t.get(`EXT_texture_filter_anisotropic`);i=e.getParameter(n.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else i=0;return i}function o(t){return t===1023||r.convert(t)===e.getParameter(e.IMPLEMENTATION_COLOR_READ_FORMAT)}function s(n){let i=n===1016&&(t.has(`EXT_color_buffer_half_float`)||t.has(`EXT_color_buffer_float`));return!(n!==1009&&n!==1015&&!i&&r.convert(n)!==e.getParameter(e.IMPLEMENTATION_COLOR_READ_TYPE))}function c(t){if(t===`highp`){if(e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.HIGH_FLOAT).precision>0&&e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.HIGH_FLOAT).precision>0)return`highp`;t=`mediump`}return t===`mediump`&&e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.MEDIUM_FLOAT).precision>0&&e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.MEDIUM_FLOAT).precision>0?`mediump`:`lowp`}let l=n.precision===void 0?`highp`:n.precision,u=c(l);u!==l&&(R(`WebGLRenderer:`,l,`not supported, using`,u,`instead.`),l=u);let d=n.reversedDepthBuffer===!0&&t.has(`EXT_clip_control`),f=n.logarithmicDepthBuffer===!0&&d===!1;n.reversedDepthBuffer===!0&&d===!1&&R(`WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer.`),n.logarithmicDepthBuffer===!0&&d===!0&&R(`WebGLRenderer: Logarithmic depth buffer is ignored when reversed depth buffer is enabled.`);let p=e.getParameter(e.MAX_TEXTURE_IMAGE_UNITS),m=e.getParameter(e.MAX_VERTEX_TEXTURE_IMAGE_UNITS),h=e.getParameter(e.MAX_TEXTURE_SIZE),g=e.getParameter(e.MAX_CUBE_MAP_TEXTURE_SIZE),_=e.getParameter(e.MAX_VERTEX_ATTRIBS),v=e.getParameter(e.MAX_VERTEX_UNIFORM_VECTORS),y=e.getParameter(e.MAX_VARYING_VECTORS),b=e.getParameter(e.MAX_FRAGMENT_UNIFORM_VECTORS),x=e.getParameter(e.MAX_SAMPLES),S=e.getParameter(e.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:a,getMaxPrecision:c,textureFormatReadable:o,textureTypeReadable:s,precision:l,logarithmicDepthBuffer:f,reversedDepthBuffer:d,maxTextures:p,maxVertexTextures:m,maxTextureSize:h,maxCubemapSize:g,maxAttributes:_,maxVertexUniforms:v,maxVaryings:y,maxFragmentUniforms:b,maxSamples:x,samples:S}}function $o(e){let t=this,n=null,r=0,i=!1,a=!1,o=new Tn,s=new W,c={value:null,needsUpdate:!1};this.uniform=c,this.numPlanes=0,this.numIntersection=0,this.init=function(e,t){let n=e.length!==0||t||r!==0||i;return i=t,r=e.length,n},this.beginShadows=function(){a=!0,u(null)},this.endShadows=function(){a=!1},this.setGlobalState=function(e,t){n=u(e,t,0)},this.setState=function(t,o,s){let d=t.clippingPlanes,f=t.clipIntersection,p=t.clipShadows,m=e.get(t);if(!i||d===null||d.length===0||a&&!p)a?u(null):l();else{let e=a?0:r,t=e*4,i=m.clippingState||null;c.value=i,i=u(d,o,t,s);for(let e=0;e!==t;++e)i[e]=n[e];m.clippingState=i,this.numIntersection=f?this.numPlanes:0,this.numPlanes+=e}};function l(){c.value!==n&&(c.value=n,c.needsUpdate=r>0),t.numPlanes=r,t.numIntersection=0}function u(e,n,r,i){let a=e===null?0:e.length,l=null;if(a!==0){if(l=c.value,i!==!0||l===null){let t=r+a*4,i=n.matrixWorldInverse;s.getNormalMatrix(i),(l===null||l.length<t)&&(l=new Float32Array(t));for(let t=0,n=r;t!==a;++t,n+=4)o.copy(e[t]).applyMatrix4(i,s),o.normal.toArray(l,n),l[n+3]=o.constant}c.value=l,c.needsUpdate=!0}return t.numPlanes=a,t.numIntersection=0,l}}var es=256,ts=3,ns=20,rs=256,is=16,as=3,os=new U,ss=new J,cs=class e{constructor(e){this._renderer=e,this._cubeSize=0,this._sourceTarget=null,this._cubeMapGenerator=new Fo(e,`PMREM`),this._blurMaterial=null,this._ggxMaterial=null,this._integrationMaterial=null}fromScene(e,t=0,n=.1,r=100,i={}){let{size:a=256,position:o=os}=i,s=this._renderer;this._setSize(a);let c=this._allocateTarget(),l=this._getSourceTarget(!0);t>0&&(l.texture.mipmapsAutoUpdate=!1);let u=s.autoClear,d=s.autoClearColor,f=s.autoClearDepth,p=s.autoClearStencil,m=e.background;s.autoClear=!0,s.autoClearColor=!0,s.autoClearDepth=!0,s.autoClearStencil=!0,m===null&&(e.background=s.getClearColor(ss));let h=new co(n,r,l);return h.position.copy(o),h.update(s,e),s.autoClear=u,s.autoClearColor=d,s.autoClearDepth=f,s.autoClearStencil=p,e.background=m,t>0&&(l.texture.mipmapsAutoUpdate=!0,this._blur(c,t)),this._applyPMREM(c),c}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubeMapGenerator.compileCubemapShader()}compileEquirectangularShader(){this._cubeMapGenerator.compileEquirectangularShader()}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._integrationMaterial!==null&&this._integrationMaterial.dispose(),this._cubeMapGenerator.dispose()}static lodToRoughness(e,t){return t>0?1-Math.sqrt(1-e/t):0}_setSize(e){this._cubeSize=Math.max(es,me(e))}_fromTexture(e,t){e.mapping===301||e.mapping===302?this._setSize(e.image.length===0?es:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4);let n=t||this._allocateTarget();return this._cubeMapGenerator.fromTexture(e,this._getSourceTarget()),this._applyPMREM(n),n}_allocateTarget(){let e=this._cubeSize,t=Io(e,!1,!1),n=Math.log2(e)-ts;for(let r=0;r<=n;r++)t.texture.mipmaps.push({width:e>>r,height:e>>r});return t.texture.name=`PMREM`,t.texture.isPMREMTexture=!0,t}_getSourceTarget(e=!1){let t=this._cubeSize,n=this._sourceTarget;return(n===null||n.width!==t||e&&n.depthBuffer===!1)&&(n!==null&&n.dispose(),this._sourceTarget=Io(t,!0,e)),this._sourceTarget}_applyPMREM(t){this._ggxMaterial===null&&(this._ggxMaterial=ls(),this._integrationMaterial=us());let n=this._cubeSize,r=t.texture.mipmaps.length-1,i=this._ggxMaterial.uniforms;i.envMap.value=this._sourceTarget.texture;let a=this._integrationMaterial.uniforms;a.envMap.value=this._sourceTarget.texture,a.sourceLod.value=Math.log2(n/is);for(let o=0;o<=r;o++){let s=e.lodToRoughness(o,r);if(o>r-as)a.roughness.value=s,this._cubeMapGenerator.render(t,o,this._integrationMaterial);else{let e=s>0?Math.log2(n)+.5*Math.log2(6/(rs*s**4))+.5:0;i.roughness.value=s,i.lodBias.value=e,this._cubeMapGenerator.render(t,o,this._ggxMaterial)}}}_blur(e,t){this._blurMaterial===null&&(this._blurMaterial=ds());let n=this._blurMaterial,r=n.uniforms,i=this._sourceTarget;r.sigma.value=Math.min(t,Math.PI)/Math.SQRT2,r.envMap.value=i.texture,this._cubeMapGenerator.render(e,0,n),r.envMap.value=e.texture,this._cubeMapGenerator.render(i,0,n)}};function ls(){return Lo(`PMREMGGXConvolution`,{envMap:{value:null},roughness:{value:0},lodBias:{value:0}},`

		#define GGX_SAMPLES ${rs}u

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float lodBias;

		#include <common>

		// Van der Corput radical inverse
		float radicalInverse_VdC( uint bits ) {

			bits = ( bits << 16u ) | ( bits >> 16u );
			bits = ( ( bits & 0x55555555u ) << 1u ) | ( ( bits & 0xAAAAAAAAu ) >> 1u );
			bits = ( ( bits & 0x33333333u ) << 2u ) | ( ( bits & 0xCCCCCCCCu ) >> 2u );
			bits = ( ( bits & 0x0F0F0F0Fu ) << 4u ) | ( ( bits & 0xF0F0F0F0u ) >> 4u );
			bits = ( ( bits & 0x00FF00FFu ) << 8u ) | ( ( bits & 0xFF00FF00u ) >> 8u );
			return float( bits ) * 2.3283064365386963e-10; // / 0x100000000

		}

		// Hammersley sequence
		vec2 hammersley( uint i, uint N ) {

			return vec2( float( i ) / float( N ), radicalInverse_VdC( i ) );

		}

		void main() {

			vec3 N = normalize( vWorldDirection );

			// For very low roughness, just sample the environment directly
			if ( roughness < 0.001 ) {

				gl_FragColor = vec4( textureLod( envMap, N, 0.0 ).rgb, 1.0 );
				return;

			}

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			// Tangent space basis for VNDF sampling
			vec3 up = abs( N.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, N ) );
			vec3 bitangent = cross( N, tangent );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			for ( uint i = 0u; i < GGX_SAMPLES; i ++ ) {

				vec2 Xi = hammersley( i, GGX_SAMPLES );

				// With V = N, sample the reflected direction directly.
				float invQ = 1.0 / ( 1.0 - Xi.x + alpha2 * Xi.x );
				float NdotL = ( 1.0 - Xi.x - alpha2 * Xi.x ) * invQ;

				if ( NdotL > 0.0 ) {

					float phi = 2.0 * PI * Xi.y;
					float sinTheta = 2.0 * alpha * sqrt( Xi.x * ( 1.0 - Xi.x ) ) * invQ;
					vec3 L = N * NdotL + ( tangent * cos( phi ) + bitangent * sin( phi ) ) * sinTheta;

					// Match the source mip to the sample's solid angle. The terms
					// independent of the sample are precomputed in lodBias.
					float d = alpha2 * invQ;
					float lod = max( log2( d ) + lodBias, 0.0 );

					// Weight by NdotL for the split-sum approximation
					prefilteredColor += textureLod( envMap, L, lod ).rgb * NdotL;
					totalWeight += NdotL;

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function us(){return Lo(`PMREMGGXIntegration`,{envMap:{value:null},roughness:{value:0},sourceLod:{value:0},sourceSize:{value:is}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float sourceLod;
		uniform int sourceSize;

		void main() {

			vec3 N = normalize( vWorldDirection );

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			float texelSize = 2.0 / float( sourceSize );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			// Pair opposite texels: only the one in N's hemisphere contributes.
			for ( int face = 0; face < 3; face ++ ) {

				for ( int y = 0; y < sourceSize; y ++ ) {

					for ( int x = 0; x < sourceSize; x ++ ) {

						vec2 uv = ( vec2( x, y ) + 0.5 ) * texelSize - 1.0;
						vec3 texelDirection = face == 0 ? vec3( 1.0, uv ) : ( face == 1 ? vec3( uv.x, 1.0, uv.y ) : vec3( uv, 1.0 ) );

						float invDistance = inversesqrt( 1.0 + dot( uv, uv ) );
						float NdotL = dot( N, texelDirection );
						texelDirection *= NdotL < 0.0 ? - 1.0 : 1.0;
						NdotL = abs( NdotL ) * invDistance;

						// With V = N, NdotH squared is ( 1 + NdotL ) / 2. Common factors
						// in the GGX distribution and texel solid angle cancel when normalized.
						float d = 1.0 + alpha2 + ( alpha2 - 1.0 ) * NdotL;
						float weight = NdotL * invDistance * invDistance * invDistance / ( d * d );

						prefilteredColor += textureLod( envMap, texelDirection, sourceLod ).rgb * weight;
						totalWeight += weight;

					}

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function ds(){return Lo(`PMREMSphericalGaussianBlur`,{envMap:{value:null},sigma:{value:0}},`

		#define SAMPLES ${ns}
		#define GOLDEN_ANGLE 2.39996322973

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float sigma;

		#include <common>

		void main() {

			vec3 outputDirection = normalize( vWorldDirection );

			vec3 up = abs( outputDirection.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, outputDirection ) );
			vec3 bitangent = cross( outputDirection, tangent );

			// Truncate the kernel at three standard deviations or at the antipode.
			float thetaMax = min( 3.0 * sigma, PI );
			float truncation = 1.0 - exp( - 0.5 * thetaMax * thetaMax / ( sigma * sigma ) );

			vec3 accumColor = vec3( 0.0 );
			float accumWeight = 0.0;

			for ( int i = 0; i < SAMPLES; i ++ ) {

				// Stratified inverse-CDF sampling of the Gaussian, placed on a golden-angle spiral.
				float stratum = ( float( i ) + 0.5 ) / float( SAMPLES );
				float theta = sigma * sqrt( - 2.0 * log( 1.0 - stratum * truncation ) );
				float phi = float( i ) * GOLDEN_ANGLE;

				vec3 offset = cos( phi ) * tangent + sin( phi ) * bitangent;
				vec3 sampleDirection = cos( theta ) * outputDirection + sin( theta ) * offset;

				// Correct the planar sample density to solid angle.
				float weight = sin( theta ) / theta;

				accumColor += weight * textureLod( envMap, sampleDirection, 0.0 ).rgb;
				accumWeight += weight;

			}

			gl_FragColor = vec4( accumColor / accumWeight, 1.0 );

		}
	`)}function fs(e){let t=new WeakMap,n=new WeakMap,r=null;function i(e,t=!1){return e==null?null:t?o(e):a(e)}function a(n){if(n&&n.isTexture){let r=n.mapping;if(r===303||r===304){if(t.has(n)){let e=t.get(n).texture;return s(e,n.mapping)}{let r=n.image;if(r&&r.height>0){let i=new Po(r.height);return i.fromEquirectangularTexture(e,n),t.set(n,i),n.addEventListener(`dispose`,l),s(i.texture,n.mapping)}return null}}}return n}function o(t){if(t&&t.isTexture&&t.isPMREMTexture!==!0){let i=t.mapping,a=i===303||i===304,o=i===301||i===302;if(a||o){let i=n.get(t),s=i===void 0?0:i.texture.pmremVersion;if(t.isRenderTargetTexture&&t.pmremVersion!==s)return r===null&&(r=new cs(e)),i=a?r.fromEquirectangular(t,i):r.fromCubemap(t,i),i.texture.pmremVersion=t.pmremVersion,n.set(t,i),i.texture;if(i!==void 0)return i.texture;{let s=t.image;return a&&s&&s.height>0||o&&s&&c(s)?(r===null&&(r=new cs(e)),i=a?r.fromEquirectangular(t):r.fromCubemap(t),i.texture.pmremVersion=t.pmremVersion,n.set(t,i),t.addEventListener(`dispose`,u),i.texture):null}}}return t}function s(e,t){return t===303?e.mapping=301:t===304&&(e.mapping=302),e}function c(e){let t=0;for(let n=0;n<6;n++)e[n]!==void 0&&t++;return t===6}function l(e){let n=e.target;n.removeEventListener(`dispose`,l);let r=t.get(n);r!==void 0&&(t.delete(n),r.dispose())}function u(e){let t=e.target;t.removeEventListener(`dispose`,u);let r=n.get(t);r!==void 0&&(n.delete(t),r.dispose())}function d(){t=new WeakMap,n=new WeakMap,r!==null&&(r.dispose(),r=null)}return{get:i,dispose:d}}function ps(e){let t={};function n(n){if(t[n]!==void 0)return t[n];let r=e.getExtension(n);return t[n]=r,r}return{has:function(e){return n(e)!==null},init:function(){n(`EXT_color_buffer_float`),n(`WEBGL_clip_cull_distance`),n(`OES_texture_float_linear`),n(`EXT_color_buffer_half_float`),n(`WEBGL_multisampled_render_to_texture`),n(`WEBGL_render_shared_exponent`)},get:function(e){let t=n(e);return t===null&&B(`WebGLRenderer: `+e+` extension not supported.`),t}}}function ms(e,t,n,r){let i={},a=new WeakMap,o=new FinalizationRegistry(e=>delete i[e]);function s(e){c(e.target)}function c(e){e.index!==null&&t.remove(e.index);for(let n in e.attributes)t.remove(e.attributes[n]);e.removeEventListener(`dispose`,s),delete i[e.id],o.unregister(e);let c=a.get(e);c&&(t.remove(c),a.delete(e)),r.releaseStatesOfGeometry(e),e.isInstancedBufferGeometry===!0&&delete e._maxInstanceCount,n.memory.geometries--}function l(e,t){return i[t.id]===void 0&&(t.addEventListener(`dispose`,s),i[t.id]=new WeakRef(t),o.register(t,t.id,t),n.memory.geometries++),t}function u(n){let r=n.attributes;for(let n in r)t.update(r[n],e.ARRAY_BUFFER)}function d(e){let n=e.index,r=e.attributes.position,i=0;if(r===void 0)return;let o=n===null?r.count-1:n.count,s=new(r.count>=65535?on:an)(Math.ceil(o/3)*6,1),c=s.array;if(n!==null){let e=n.array;i=n.version;for(let t=0,n=0;t<o;t+=3){let r=e[t+0],i=e[t+1],a=e[t+2];c[n++]=r,c[n++]=i,c[n++]=i,c[n++]=a,c[n++]=a,c[n++]=r}}else{i=r.version;for(let e=0,t=0;e<o;e+=3){let n=e+0,r=e+1,i=e+2;c[t++]=n,c[t++]=r,c[t++]=r,c[t++]=i,c[t++]=i,c[t++]=n}}s.version=i;let l=a.get(e);l&&t.remove(l),a.set(e,s)}function f(e){let t=a.get(e);if(t){let n=e.index;n!==null&&t.version<n.version&&d(e)}else d(e);return a.get(e)}function p(){for(let e in i){let t=i[e].deref();t!==void 0&&c(t)}}return{get:l,update:u,getWireframeAttribute:f,dispose:p}}function hs(e,t,n){let r;function i(e){r=e}let a,o;function s(e){a=e.type,o=e.bytesPerElement}function c(t,i){e.drawElements(r,i,a,t*o),n.update(i,r,1)}function l(t,i,s){s!==0&&(e.drawElementsInstanced(r,i,a,t*o,s),n.update(i,r,s))}function u(e,i,o){if(o===0)return;t.get(`WEBGL_multi_draw`).multiDrawElementsWEBGL(r,i,0,a,e,0,o);let s=0;for(let e=0;e<o;e++)s+=i[e];n.update(s,r,1)}this.setMode=i,this.setIndex=s,this.render=c,this.renderInstances=l,this.renderMultiDraw=u}function gs(e){let t={geometries:0,textures:0},n={frame:0,calls:0,triangles:0,points:0,lines:0};function r(t,r,i){switch(n.calls++,r){case e.TRIANGLES:n.triangles+=t/3*i;break;case e.LINES:n.lines+=t/2*i;break;case e.LINE_STRIP:n.lines+=i*(t-1);break;case e.LINE_LOOP:n.lines+=i*t;break;case e.POINTS:n.points+=i*t;break;default:z(`WebGLInfo: Unknown draw mode:`,r)}}function i(){n.calls=0,n.triangles=0,n.points=0,n.lines=0}return{memory:t,render:n,programs:null,autoReset:!0,reset:i,update:r}}function _s(e,t,n){let r=new WeakMap,i=new Fe;function a(a,o,s){let c=a.morphTargetInfluences,l=o.morphAttributes.position||o.morphAttributes.normal||o.morphAttributes.color,d=l===void 0?0:l.length,f=r.get(o);if(f===void 0||f.count!==d){f!==void 0&&f.texture.dispose();let e=o.morphAttributes.position!==void 0,n=o.morphAttributes.normal!==void 0,a=o.morphAttributes.color!==void 0,s=o.morphAttributes.position||[],c=o.morphAttributes.normal||[],l=o.morphAttributes.color||[],m=0;e===!0&&(m=1),n===!0&&(m=2),a===!0&&(m=3);let h=o.attributes.position.count*m,g=1;h>t.maxTextureSize&&(g=Math.ceil(h/t.maxTextureSize),h=t.maxTextureSize);let _=new Float32Array(h*g*4*d),v=new Re(_,h,g,d);v.type=u,v.needsUpdate=!0;let y=m*4;for(let t=0;t<d;t++){let r=s[t],o=c[t],u=l[t],d=h*g*4*t;for(let t=0;t<r.count;t++){let s=t*y;e===!0&&(i.fromBufferAttribute(r,t),_[d+s+0]=i.x,_[d+s+1]=i.y,_[d+s+2]=i.z,_[d+s+3]=0),n===!0&&(i.fromBufferAttribute(o,t),_[d+s+4]=i.x,_[d+s+5]=i.y,_[d+s+6]=i.z,_[d+s+7]=0),a===!0&&(i.fromBufferAttribute(u,t),_[d+s+8]=i.x,_[d+s+9]=i.y,_[d+s+10]=i.z,_[d+s+11]=u.itemSize===4?i.w:1)}}f={count:d,texture:v,size:new H(h,g)},r.set(o,f);function p(){v.dispose(),r.delete(o),o.removeEventListener(`dispose`,p)}o.addEventListener(`dispose`,p)}if(a.isInstancedMesh===!0&&a.morphTexture!==null)s.getUniforms().setValue(e,`morphTexture`,a.morphTexture,n);else{let t=0;for(let e=0;e<c.length;e++)t+=c[e];let n=o.morphTargetsRelative?1:1-t;s.getUniforms().setValue(e,`morphTargetBaseInfluence`,n),s.getUniforms().setValue(e,`morphTargetInfluences`,c)}s.getUniforms().setValue(e,`morphTargetsTexture`,f.texture,n),s.getUniforms().setValue(e,`morphTargetsTextureSize`,f.size)}return{update:a}}function vs(e,t,n,r,i){let a=new WeakMap;function o(r){let o=i.render.frame,s=r.geometry,l=t.get(r,s);if(a.get(l)!==o&&(t.update(l),a.set(l,o)),r.isInstancedMesh&&(r.hasEventListener(`dispose`,c)===!1&&r.addEventListener(`dispose`,c),a.get(r)!==o&&(n.update(r.instanceMatrix,e.ARRAY_BUFFER),r.instanceColor!==null&&n.update(r.instanceColor,e.ARRAY_BUFFER),a.set(r,o))),r.isSkinnedMesh){let e=r.skeleton;a.get(e)!==o&&(e.update(),a.set(e,o))}return l}function s(){a=new WeakMap}function c(e){let t=e.target;t.removeEventListener(`dispose`,c),r.releaseStatesOfObject(t),n.remove(t.instanceMatrix),t.instanceColor!==null&&n.remove(t.instanceColor)}return{update:o,dispose:s}}var ys={1:`LINEAR_TONE_MAPPING`,2:`REINHARD_TONE_MAPPING`,3:`CINEON_TONE_MAPPING`,4:`ACES_FILMIC_TONE_MAPPING`,6:`AGX_TONE_MAPPING`,7:`NEUTRAL_TONE_MAPPING`,5:`CUSTOM_TONE_MAPPING`};function bs(e,t,n,r,i,a){let o=new Le(t,n,{type:e,depthBuffer:i,stencilBuffer:a,samples:r?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),s=null,c=null,l=null,u=new xn;u.setAttribute(`position`,new sn([-1,3,0,-1,-1,0,3,-1,0],3)),u.setAttribute(`uv`,new sn([0,2,0,0,2,0],2));let f=new fa({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),p=new Zn(u,f),h=new ro(-1,1,1,-1,0,1),g=null,v=null,y=!1,b,x=null,S=[],C=!1,w=performance.now();this.setSize=function(e,t){o.setSize(e,t),s!==null&&s.setSize(e,t),c!==null&&c.setSize(e,t);for(let n=0;n<S.length;n++){let r=S[n];r.setSize&&r.setSize(e,t)}},this.setEffects=function(e){S=e,C=S.length>0&&S[0].isRenderPass===!0;let t=o.width,n=o.height;S.length>0&&s===null&&(s=new Le(t,n,{type:d,depthBuffer:!1,stencilBuffer:!1}),c=new Le(t,n,{type:d,depthBuffer:!1,stencilBuffer:!1}));let r=i===!0&&S.some(e=>e.needsDepthTexture===!0);r!==(o.depthTexture!==null)&&(r===!0&&l===null&&(l=new Tr(t,n),a===!0&&(l.format=_,l.type=m)),o.dispose(),o.depthTexture=r?l:null,o.resolveDepthBuffer=r,o.storeMultisampledDepthBuffer=r);for(let e=0;e<S.length;e++){let i=S[e];i.setSize&&i.setSize(t,n),r&&i.needsDepthTexture===!0&&i.setDepthTexture&&i.setDepthTexture(l)}},this.begin=function(e,t){if(y||e.toneMapping===0&&S.length===0)return!1;if(x=t,t!==null){let e=t.width,n=t.height;(o.width!==e||o.height!==n)&&this.setSize(e,n)}return C===!1&&e.setRenderTarget(o),b=e.toneMapping,e.toneMapping=0,!0},this.hasRenderPass=function(){return C},this.end=function(e){e.toneMapping=b,y=!0;let t=performance.now(),n=(t-w)/1e3;w=t;let r=o,i=s;for(let t=0;t<S.length;t++){let a=S[t];a.enabled!==!1&&(a.render(e,i,r,n),a.needsSwap!==!1&&(r=i,i=i===s?c:s))}if(g!==e.outputColorSpace||v!==e.toneMapping){g=e.outputColorSpace,v=e.toneMapping,f.defines={},Te.getTransfer(g)===`srgb`&&(f.defines.SRGB_TRANSFER=``);let t=ys[v];t&&(f.defines[t]=``),f.needsUpdate=!0}f.uniforms.tDiffuse.value=r.texture,e.setRenderTarget(x),e.render(p,h),x=null,y=!1},this.isCompositing=function(){return y},this.dispose=function(){o.dispose(),s!==null&&s.dispose(),c!==null&&c.dispose(),l!==null&&l.dispose(),u.dispose(),f.dispose()}}var xs=new Pe,Ss=new Tr(1,1),Cs=new Er(1),ws=new Re,Ts=new K,Es=new Cr,Ds=[],Os=[],ks=new Float32Array(16),As=new Float32Array(9),js=new Float32Array(4);function Ms(e,t,n){let r=e[0];if(r<=0||r>0)return e;let i=t*n,a=Ds[i];if(a===void 0&&(a=new Float32Array(i),Ds[i]=a),t!==0){r.toArray(a,0);for(let r=1,i=0;r!==t;++r)i+=n,e[r].toArray(a,i)}return a}function Ns(e,t){if(e.length!==t.length)return!1;for(let n=0,r=e.length;n<r;n++)if(e[n]!==t[n])return!1;return!0}function Ps(e,t){for(let n=0,r=t.length;n<r;n++)e[n]=t[n]}function Fs(e,t){let n=Os[t];n===void 0&&(n=new Int32Array(t),Os[t]=n);for(let r=0;r!==t;++r)n[r]=e.allocateTextureUnit();return n}function Is(e,t){let n=this.cache;n[0]!==t&&(e.uniform1f(this.addr,t),n[0]=t)}function Ls(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2f(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(Ns(n,t))return;e.uniform2fv(this.addr,t),Ps(n,t)}}function Rs(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3f(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else if(t.r!==void 0)(n[0]!==t.r||n[1]!==t.g||n[2]!==t.b)&&(e.uniform3f(this.addr,t.r,t.g,t.b),n[0]=t.r,n[1]=t.g,n[2]=t.b);else{if(Ns(n,t))return;e.uniform3fv(this.addr,t),Ps(n,t)}}function zs(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4f(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(Ns(n,t))return;e.uniform4fv(this.addr,t),Ps(n,t)}}function Bs(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(Ns(n,t))return;e.uniformMatrix2fv(this.addr,!1,t),Ps(n,t)}else{if(Ns(n,r))return;js.set(r),e.uniformMatrix2fv(this.addr,!1,js),Ps(n,r)}}function Vs(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(Ns(n,t))return;e.uniformMatrix3fv(this.addr,!1,t),Ps(n,t)}else{if(Ns(n,r))return;As.set(r),e.uniformMatrix3fv(this.addr,!1,As),Ps(n,r)}}function Hs(e,t){let n=this.cache,r=t.elements;if(r===void 0){if(Ns(n,t))return;e.uniformMatrix4fv(this.addr,!1,t),Ps(n,t)}else{if(Ns(n,r))return;ks.set(r),e.uniformMatrix4fv(this.addr,!1,ks),Ps(n,r)}}function Us(e,t){let n=this.cache;t=Number(t),n[0]!==t&&(e.uniform1i(this.addr,t),n[0]=t)}function Ws(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2i(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(Ns(n,t))return;e.uniform2iv(this.addr,t),Ps(n,t)}}function Gs(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3i(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else{if(Ns(n,t))return;e.uniform3iv(this.addr,t),Ps(n,t)}}function Ks(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4i(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(Ns(n,t))return;e.uniform4iv(this.addr,t),Ps(n,t)}}function qs(e,t){let n=this.cache;n[0]!==t&&(e.uniform1ui(this.addr,t),n[0]=t)}function Js(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y)&&(e.uniform2ui(this.addr,t.x,t.y),n[0]=t.x,n[1]=t.y);else{if(Ns(n,t))return;e.uniform2uiv(this.addr,t),Ps(n,t)}}function Ys(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z)&&(e.uniform3ui(this.addr,t.x,t.y,t.z),n[0]=t.x,n[1]=t.y,n[2]=t.z);else{if(Ns(n,t))return;e.uniform3uiv(this.addr,t),Ps(n,t)}}function Xs(e,t){let n=this.cache;if(t.x!==void 0)(n[0]!==t.x||n[1]!==t.y||n[2]!==t.z||n[3]!==t.w)&&(e.uniform4ui(this.addr,t.x,t.y,t.z,t.w),n[0]=t.x,n[1]=t.y,n[2]=t.z,n[3]=t.w);else{if(Ns(n,t))return;e.uniform4uiv(this.addr,t),Ps(n,t)}}function Zs(e){return e.version===0&&(e.compareFunction=519,e.needsUpdate=!0),e}function Qs(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i);let a;a=this.type===e.SAMPLER_2D_SHADOW?Zs(Ss):xs,n.setTexture2D(t||a,i)}function $s(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i),n.setTexture3D(t||Ts,i)}function ec(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i);let a;a=this.type===e.SAMPLER_CUBE_SHADOW?Zs(Cs):Es,n.setTextureCube(t||a,i)}function tc(e,t,n){let r=this.cache,i=n.allocateTextureUnit();r[0]!==i&&(e.uniform1i(this.addr,i),r[0]=i),n.setTexture2DArray(t||ws,i)}function nc(e){switch(e){case 5126:return Is;case 35664:return Ls;case 35665:return Rs;case 35666:return zs;case 35674:return Bs;case 35675:return Vs;case 35676:return Hs;case 5124:case 35670:return Us;case 35667:case 35671:return Ws;case 35668:case 35672:return Gs;case 35669:case 35673:return Ks;case 5125:return qs;case 36294:return Js;case 36295:return Ys;case 36296:return Xs;case 35678:case 36198:case 36298:case 36306:case 35682:return Qs;case 35679:case 36299:case 36307:return $s;case 35680:case 36300:case 36308:case 36293:return ec;case 36289:case 36303:case 36311:case 36292:return tc}}function rc(e,t){e.uniform1fv(this.addr,t)}function ic(e,t){let n=Ms(t,this.size,2);e.uniform2fv(this.addr,n)}function ac(e,t){let n=Ms(t,this.size,3);e.uniform3fv(this.addr,n)}function oc(e,t){let n=Ms(t,this.size,4);e.uniform4fv(this.addr,n)}function sc(e,t){let n=Ms(t,this.size,4);e.uniformMatrix2fv(this.addr,!1,n)}function cc(e,t){let n=Ms(t,this.size,9);e.uniformMatrix3fv(this.addr,!1,n)}function lc(e,t){let n=Ms(t,this.size,16);e.uniformMatrix4fv(this.addr,!1,n)}function uc(e,t){e.uniform1iv(this.addr,t)}function dc(e,t){e.uniform2iv(this.addr,t)}function fc(e,t){e.uniform3iv(this.addr,t)}function pc(e,t){e.uniform4iv(this.addr,t)}function mc(e,t){e.uniform1uiv(this.addr,t)}function hc(e,t){e.uniform2uiv(this.addr,t)}function gc(e,t){e.uniform3uiv(this.addr,t)}function _c(e,t){e.uniform4uiv(this.addr,t)}function vc(e,t,n){let r=this.cache,i=t.length,a=Fs(n,i);Ns(r,a)||(e.uniform1iv(this.addr,a),Ps(r,a));let o;o=this.type===e.SAMPLER_2D_SHADOW?Zs(Ss):xs;for(let e=0;e!==i;++e)n.setTexture2D(t[e]||o,a[e])}function yc(e,t,n){let r=this.cache,i=t.length,a=Fs(n,i);Ns(r,a)||(e.uniform1iv(this.addr,a),Ps(r,a));for(let e=0;e!==i;++e)n.setTexture3D(t[e]||Ts,a[e])}function bc(e,t,n){let r=this.cache,i=t.length,a=Fs(n,i);Ns(r,a)||(e.uniform1iv(this.addr,a),Ps(r,a));let o;o=this.type===e.SAMPLER_CUBE_SHADOW?Zs(Cs):Es;for(let e=0;e!==i;++e)n.setTextureCube(t[e]||o,a[e])}function xc(e,t,n){let r=this.cache,i=t.length,a=Fs(n,i);Ns(r,a)||(e.uniform1iv(this.addr,a),Ps(r,a));for(let e=0;e!==i;++e)n.setTexture2DArray(t[e]||ws,a[e])}function Sc(e){switch(e){case 5126:return rc;case 35664:return ic;case 35665:return ac;case 35666:return oc;case 35674:return sc;case 35675:return cc;case 35676:return lc;case 5124:case 35670:return uc;case 35667:case 35671:return dc;case 35668:case 35672:return fc;case 35669:case 35673:return pc;case 5125:return mc;case 36294:return hc;case 36295:return gc;case 36296:return _c;case 35678:case 36198:case 36298:case 36306:case 35682:return vc;case 35679:case 36299:case 36307:return yc;case 35680:case 36300:case 36308:case 36293:return bc;case 36289:case 36303:case 36311:case 36292:return xc}}var Cc=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.setValue=nc(t.type)}},wc=class{constructor(e,t,n){this.id=e,this.addr=n,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=Sc(t.type)}},Tc=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,n){let r=this.seq;for(let i=0,a=r.length;i!==a;++i){let a=r[i];a.setValue(e,t[a.id],n)}}},Ec=/(\w+)(\])?(\[|\.)?/g;function Dc(e,t){e.seq.push(t),e.map[t.id]=t}function Oc(e,t,n){let r=e.name,i=r.length;for(Ec.lastIndex=0;;){let a=Ec.exec(r),o=Ec.lastIndex,s=a[1],c=a[2]===`]`,l=a[3];if(c&&(s|=0),l===void 0||l===`[`&&o+2===i){Dc(n,l===void 0?new Cc(s,e,t):new wc(s,e,t));break}{let e=n.map[s];e===void 0&&(e=new Tc(s),Dc(n,e)),n=e}}}var kc=class{constructor(e,t){this.seq=[],this.map={};let n=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let r=0;r<n;++r){let n=e.getActiveUniform(t,r);Oc(n,e.getUniformLocation(t,n.name),this)}let r=[],i=[];for(let t of this.seq)t.type===e.SAMPLER_2D_SHADOW||t.type===e.SAMPLER_CUBE_SHADOW||t.type===e.SAMPLER_2D_ARRAY_SHADOW?r.push(t):i.push(t);r.length>0&&(this.seq=r.concat(i))}setValue(e,t,n,r){let i=this.map[t];i!==void 0&&i.setValue(e,n,r)}setOptional(e,t,n){let r=t[n];r!==void 0&&this.setValue(e,n,r)}static upload(e,t,n,r){for(let i=0,a=t.length;i!==a;++i){let a=t[i],o=n[a.id];o.needsUpdate!==!1&&a.setValue(e,o.value,r)}}static seqWithValue(e,t){let n=[];for(let r=0,i=e.length;r!==i;++r){let i=e[r];i.id in t&&n.push(i)}return n}};function Ac(e,t,n){let r=e.createShader(t);return e.shaderSource(r,n),e.compileShader(r),r}var jc=37297,Mc=0;function Nc(e,t){let n=e.split(`
`),r=[],i=Math.max(t-6,0),a=Math.min(t+6,n.length);for(let e=i;e<a;e++){let i=e+1;r.push(`${i===t?`>`:` `} ${i}: ${n[e]}`)}return r.join(`
`)}var Pc=new W;function Fc(e){Te._getMatrix(Pc,Te.workingColorSpace,e);let t=`mat3( ${Pc.elements.map(e=>e.toFixed(4))} )`;switch(Te.getTransfer(e)){case j:return[t,`LinearTransferOETF`];case M:return[t,`sRGBTransferOETF`];default:return R(`WebGLProgram: Unsupported color space: `,e),[t,`LinearTransferOETF`]}}function Ic(e,t,n){let r=e.getShaderParameter(t,e.COMPILE_STATUS),i=(e.getShaderInfoLog(t)||``).trim();if(r&&i===``)return``;let a=/ERROR: 0:(\d+)/.exec(i);if(a){let r=parseInt(a[1]);return n.toUpperCase()+`

`+i+`

`+Nc(e.getShaderSource(t),r)}return i}function Lc(e,t){let n=Fc(t);return[`vec4 ${e}( vec4 value ) {`,`	return ${n[1]}( vec4( ${n[0]} * value.rgb, value.a ) );`,`}`].join(`
`)}var Rc={1:`Linear`,2:`Reinhard`,3:`Cineon`,4:`ACESFilmic`,6:`AgX`,7:`Neutral`,5:`Custom`};function zc(e,t){let n=Rc[t];return n===void 0?(R(`WebGLProgram: Unsupported toneMapping:`,t),`vec3 `+e+`( vec3 color ) { return LinearToneMapping( color ); }`):`vec3 `+e+`( vec3 color ) { return `+n+`ToneMapping( color ); }`}var Bc=new U;function Vc(){return Te.getLuminanceCoefficients(Bc),[`float luminance( const in vec3 rgb ) {`,`	const vec3 weights = vec3( ${Bc.x.toFixed(4)}, ${Bc.y.toFixed(4)}, ${Bc.z.toFixed(4)} );`,`	return dot( weights, rgb );`,`}`].join(`
`)}function Hc(e){return[e.extensionClipCullDistance?`#extension GL_ANGLE_clip_cull_distance : require`:``,e.extensionMultiDraw?`#extension GL_ANGLE_multi_draw : require`:``].filter(Gc).join(`
`)}function Uc(e){let t=[];for(let n in e){let r=e[n];r!==!1&&t.push(`#define `+n+` `+r)}return t.join(`
`)}function Wc(e,t){let n={},r=e.getProgramParameter(t,e.ACTIVE_ATTRIBUTES);for(let i=0;i<r;i++){let r=e.getActiveAttrib(t,i),a=r.name,o=1;r.type===e.FLOAT_MAT2&&(o=2),r.type===e.FLOAT_MAT3&&(o=3),r.type===e.FLOAT_MAT4&&(o=4),n[a]={type:r.type,location:e.getAttribLocation(t,a),locationSize:o}}return n}function Gc(e){return e!==``}function Kc(e,t){let n=t.numSpotLightShadows+t.numSpotLightMaps-t.numSpotLightShadowsWithMaps;return e.replace(/NUM_SUN_LIGHTS/g,t.numSunLights).replace(/NUM_DIR_LIGHTS/g,t.numDirLights).replace(/NUM_SPOT_LIGHTS/g,t.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,t.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,n).replace(/NUM_RECT_AREA_LIGHTS/g,t.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,t.numPointLights).replace(/NUM_HEMI_LIGHTS/g,t.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,t.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,t.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,t.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,t.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,t.numPointLightShadows).replace(/NUM_LIGHT_PROBE_GRIDS/g,t.numLightProbeGrids)}function qc(e,t){return e.replace(/NUM_CLIPPING_PLANES/g,t.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,t.numClippingPlanes-t.numClipIntersection)}var Jc=/^[ \t]*#include +<([\w\d./]+)>/gm;function Yc(e){return e.replace(Jc,Xc)}function Xc(e,t){let n=No[t];if(n===void 0)throw Error(`THREE.WebGLProgram: Can not resolve #include <`+t+`>`);return Yc(n)}var Zc=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function Qc(e){return e.replace(Zc,$c)}function $c(e,t,n,r){let i=``;for(let e=parseInt(t);e<parseInt(n);e++)i+=r.replace(/\[\s*i\s*\]/g,`[ `+e+` ]`).replace(/UNROLLED_LOOP_INDEX/g,e);return i}function el(e){let t=`precision ${e.precision} float;
	precision ${e.precision} int;
	precision ${e.precision} sampler2D;
	precision ${e.precision} samplerCube;
	precision ${e.precision} sampler3D;
	precision ${e.precision} sampler2DArray;
	precision ${e.precision} sampler2DShadow;
	precision ${e.precision} samplerCubeShadow;
	precision ${e.precision} sampler2DArrayShadow;
	precision ${e.precision} isampler2D;
	precision ${e.precision} isampler3D;
	precision ${e.precision} isamplerCube;
	precision ${e.precision} isampler2DArray;
	precision ${e.precision} usampler2D;
	precision ${e.precision} usampler3D;
	precision ${e.precision} usamplerCube;
	precision ${e.precision} usampler2DArray;
	`;return e.precision===`highp`?t+=`
#define HIGH_PRECISION`:e.precision===`mediump`?t+=`
#define MEDIUM_PRECISION`:e.precision===`lowp`&&(t+=`
#define LOW_PRECISION`),t}var tl={1:`SHADOWMAP_TYPE_PCF`,3:`SHADOWMAP_TYPE_VSM`};function nl(e){return tl[e.shadowMapType]||`SHADOWMAP_TYPE_BASIC`}var rl={302:`ENVMAP_MODE_REFRACTION`};function il(e){return e.envMap===!1?`ENVMAP_MODE_REFLECTION`:rl[e.envMapMode]||`ENVMAP_MODE_REFLECTION`}var al={0:`ENVMAP_BLENDING_MULTIPLY`,1:`ENVMAP_BLENDING_MIX`,2:`ENVMAP_BLENDING_ADD`};function ol(e){return e.envMap===!1?`ENVMAP_BLENDING_NONE`:al[e.combine]||`ENVMAP_BLENDING_NONE`}function sl(e,t,n,r){let i=e.getContext(),a=n.defines,o=n.vertexShader,s=n.fragmentShader,c=nl(n),l=n.envMapPMREM===!0?`ENVMAP_TYPE_PMREM`:`ENVMAP_TYPE_CUBE`,u=il(n),d=ol(n),f=Hc(n),p=Uc(a),m=i.createProgram(),h,g,_=n.glslVersion?`#version `+n.glslVersion+`
`:``;n.isRawShaderMaterial?(h=[`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p].filter(Gc).join(`
`),h.length>0&&(h+=`
`),g=[`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p].filter(Gc).join(`
`),g.length>0&&(g+=`
`)):(h=[el(n),`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p,n.extensionClipCullDistance?`#define USE_CLIP_DISTANCE`:``,n.batching?`#define USE_BATCHING`:``,n.batchingColor?`#define USE_BATCHING_COLOR`:``,n.instancing?`#define USE_INSTANCING`:``,n.instancingColor?`#define USE_INSTANCING_COLOR`:``,n.instancingMorph?`#define USE_INSTANCING_MORPH`:``,n.useFog&&n.fog?`#define USE_FOG`:``,n.useFog&&n.fogExp2?`#define FOG_EXP2`:``,n.map?`#define USE_MAP`:``,n.envMap?`#define USE_ENVMAP`:``,n.envMap?`#define `+u:``,n.lightMap?`#define USE_LIGHTMAP`:``,n.aoMap?`#define USE_AOMAP`:``,n.bumpMap?`#define USE_BUMPMAP`:``,n.normalMap?`#define USE_NORMALMAP`:``,n.normalMapObjectSpace?`#define USE_NORMALMAP_OBJECTSPACE`:``,n.normalMapTangentSpace?`#define USE_NORMALMAP_TANGENTSPACE`:``,n.displacementMap?`#define USE_DISPLACEMENTMAP`:``,n.emissiveMap?`#define USE_EMISSIVEMAP`:``,n.anisotropy?`#define USE_ANISOTROPY`:``,n.anisotropyMap?`#define USE_ANISOTROPYMAP`:``,n.clearcoatMap?`#define USE_CLEARCOATMAP`:``,n.clearcoatRoughnessMap?`#define USE_CLEARCOAT_ROUGHNESSMAP`:``,n.clearcoatNormalMap?`#define USE_CLEARCOAT_NORMALMAP`:``,n.diffuseRoughnessMap?`#define USE_DIFFUSE_ROUGHNESSMAP`:``,n.iridescenceMap?`#define USE_IRIDESCENCEMAP`:``,n.iridescenceThicknessMap?`#define USE_IRIDESCENCE_THICKNESSMAP`:``,n.specularMap?`#define USE_SPECULARMAP`:``,n.specularColorMap?`#define USE_SPECULAR_COLORMAP`:``,n.specularIntensityMap?`#define USE_SPECULAR_INTENSITYMAP`:``,n.roughnessMap?`#define USE_ROUGHNESSMAP`:``,n.metalnessMap?`#define USE_METALNESSMAP`:``,n.alphaMap?`#define USE_ALPHAMAP`:``,n.alphaHash?`#define USE_ALPHAHASH`:``,n.transmission?`#define USE_TRANSMISSION`:``,n.transmissionMap?`#define USE_TRANSMISSIONMAP`:``,n.thicknessMap?`#define USE_THICKNESSMAP`:``,n.sheenColorMap?`#define USE_SHEEN_COLORMAP`:``,n.sheenRoughnessMap?`#define USE_SHEEN_ROUGHNESSMAP`:``,n.mapUv?`#define MAP_UV `+n.mapUv:``,n.alphaMapUv?`#define ALPHAMAP_UV `+n.alphaMapUv:``,n.lightMapUv?`#define LIGHTMAP_UV `+n.lightMapUv:``,n.aoMapUv?`#define AOMAP_UV `+n.aoMapUv:``,n.emissiveMapUv?`#define EMISSIVEMAP_UV `+n.emissiveMapUv:``,n.bumpMapUv?`#define BUMPMAP_UV `+n.bumpMapUv:``,n.normalMapUv?`#define NORMALMAP_UV `+n.normalMapUv:``,n.displacementMapUv?`#define DISPLACEMENTMAP_UV `+n.displacementMapUv:``,n.metalnessMapUv?`#define METALNESSMAP_UV `+n.metalnessMapUv:``,n.roughnessMapUv?`#define ROUGHNESSMAP_UV `+n.roughnessMapUv:``,n.anisotropyMapUv?`#define ANISOTROPYMAP_UV `+n.anisotropyMapUv:``,n.clearcoatMapUv?`#define CLEARCOATMAP_UV `+n.clearcoatMapUv:``,n.clearcoatNormalMapUv?`#define CLEARCOAT_NORMALMAP_UV `+n.clearcoatNormalMapUv:``,n.clearcoatRoughnessMapUv?`#define CLEARCOAT_ROUGHNESSMAP_UV `+n.clearcoatRoughnessMapUv:``,n.diffuseRoughnessMapUv?`#define DIFFUSE_ROUGHNESSMAP_UV `+n.diffuseRoughnessMapUv:``,n.iridescenceMapUv?`#define IRIDESCENCEMAP_UV `+n.iridescenceMapUv:``,n.iridescenceThicknessMapUv?`#define IRIDESCENCE_THICKNESSMAP_UV `+n.iridescenceThicknessMapUv:``,n.sheenColorMapUv?`#define SHEEN_COLORMAP_UV `+n.sheenColorMapUv:``,n.sheenRoughnessMapUv?`#define SHEEN_ROUGHNESSMAP_UV `+n.sheenRoughnessMapUv:``,n.specularMapUv?`#define SPECULARMAP_UV `+n.specularMapUv:``,n.specularColorMapUv?`#define SPECULAR_COLORMAP_UV `+n.specularColorMapUv:``,n.specularIntensityMapUv?`#define SPECULAR_INTENSITYMAP_UV `+n.specularIntensityMapUv:``,n.transmissionMapUv?`#define TRANSMISSIONMAP_UV `+n.transmissionMapUv:``,n.thicknessMapUv?`#define THICKNESSMAP_UV `+n.thicknessMapUv:``,n.vertexTangents&&n.flatShading===!1?`#define USE_TANGENT`:``,n.vertexNormals?`#define HAS_NORMAL`:``,n.vertexColors?`#define USE_COLOR`:``,n.vertexAlphas?`#define USE_COLOR_ALPHA`:``,n.vertexUv1s?`#define USE_UV1`:``,n.vertexUv2s?`#define USE_UV2`:``,n.vertexUv3s?`#define USE_UV3`:``,n.pointsUvs?`#define USE_POINTS_UV`:``,n.flatShading?`#define FLAT_SHADED`:``,n.skinning?`#define USE_SKINNING`:``,n.morphTargets?`#define USE_MORPHTARGETS`:``,n.morphNormals&&n.flatShading===!1?`#define USE_MORPHNORMALS`:``,n.morphColors?`#define USE_MORPHCOLORS`:``,n.morphTargetsCount>0?`#define MORPHTARGETS_TEXTURE_STRIDE `+n.morphTextureStride:``,n.morphTargetsCount>0?`#define MORPHTARGETS_COUNT `+n.morphTargetsCount:``,n.doubleSided?`#define DOUBLE_SIDED`:``,n.flipSided?`#define FLIP_SIDED`:``,n.shadowMapEnabled?`#define USE_SHADOWMAP`:``,n.shadowMapEnabled?`#define `+c:``,n.sizeAttenuation?`#define USE_SIZEATTENUATION`:``,n.logarithmicDepthBuffer?`#define USE_LOGARITHMIC_DEPTH_BUFFER`:``,n.reversedDepthBuffer?`#define USE_REVERSED_DEPTH_BUFFER`:``,`uniform mat4 modelMatrix;`,`uniform mat4 modelViewMatrix;`,`uniform mat4 projectionMatrix;`,`uniform mat4 viewMatrix;`,`uniform mat3 normalMatrix;`,`uniform vec3 cameraPosition;`,`uniform bool isOrthographic;`,`#ifdef USE_INSTANCING`,`	attribute mat4 instanceMatrix;`,`#endif`,`#ifdef USE_INSTANCING_COLOR`,`	attribute vec3 instanceColor;`,`#endif`,`#ifdef USE_INSTANCING_MORPH`,`	uniform sampler2D morphTexture;`,`#endif`,`attribute vec3 position;`,`attribute vec3 normal;`,`attribute vec2 uv;`,`#ifdef USE_UV1`,`	attribute vec2 uv1;`,`#endif`,`#ifdef USE_UV2`,`	attribute vec2 uv2;`,`#endif`,`#ifdef USE_UV3`,`	attribute vec2 uv3;`,`#endif`,`#ifdef USE_TANGENT`,`	attribute vec4 tangent;`,`#endif`,`#if defined( USE_COLOR_ALPHA )`,`	attribute vec4 color;`,`#elif defined( USE_COLOR )`,`	attribute vec3 color;`,`#endif`,`#ifdef USE_SKINNING`,`	attribute vec4 skinIndex;`,`	attribute vec4 skinWeight;`,`#endif`,`
`].filter(Gc).join(`
`),g=[el(n),`#define SHADER_TYPE `+n.shaderType,`#define SHADER_NAME `+n.shaderName,p,n.useFog&&n.fog?`#define USE_FOG`:``,n.useFog&&n.fogExp2?`#define FOG_EXP2`:``,n.alphaToCoverage?`#define ALPHA_TO_COVERAGE`:``,n.map?`#define USE_MAP`:``,n.matcap?`#define USE_MATCAP`:``,n.envMap?`#define USE_ENVMAP`:``,n.envMap?`#define `+l:``,n.envMap?`#define `+u:``,n.envMap?`#define `+d:``,n.envMapPMREM?`#define ENVMAP_MAX_LOD `+n.envMapMaxLod+`.0`:``,n.envMapPMREM?`#define ENVMAP_SIZE `+n.envMapSize+`.0`:``,n.lightMap?`#define USE_LIGHTMAP`:``,n.aoMap?`#define USE_AOMAP`:``,n.bumpMap?`#define USE_BUMPMAP`:``,n.normalMap?`#define USE_NORMALMAP`:``,n.normalMapObjectSpace?`#define USE_NORMALMAP_OBJECTSPACE`:``,n.normalMapTangentSpace?`#define USE_NORMALMAP_TANGENTSPACE`:``,n.packedNormalMap?`#define USE_PACKED_NORMALMAP`:``,n.emissiveMap?`#define USE_EMISSIVEMAP`:``,n.anisotropy?`#define USE_ANISOTROPY`:``,n.anisotropyMap?`#define USE_ANISOTROPYMAP`:``,n.clearcoat?`#define USE_CLEARCOAT`:``,n.clearcoatMap?`#define USE_CLEARCOATMAP`:``,n.clearcoatRoughnessMap?`#define USE_CLEARCOAT_ROUGHNESSMAP`:``,n.clearcoatNormalMap?`#define USE_CLEARCOAT_NORMALMAP`:``,n.diffuseRoughness?`#define USE_DIFFUSE_ROUGHNESS`:``,n.diffuseRoughnessMap?`#define USE_DIFFUSE_ROUGHNESSMAP`:``,n.dispersion?`#define USE_DISPERSION`:``,n.retroreflection?`#define USE_RETROREFLECTION`:``,n.iridescence?`#define USE_IRIDESCENCE`:``,n.iridescenceMap?`#define USE_IRIDESCENCEMAP`:``,n.iridescenceThicknessMap?`#define USE_IRIDESCENCE_THICKNESSMAP`:``,n.specularMap?`#define USE_SPECULARMAP`:``,n.specularColorMap?`#define USE_SPECULAR_COLORMAP`:``,n.specularIntensityMap?`#define USE_SPECULAR_INTENSITYMAP`:``,n.roughnessMap?`#define USE_ROUGHNESSMAP`:``,n.metalnessMap?`#define USE_METALNESSMAP`:``,n.alphaMap?`#define USE_ALPHAMAP`:``,n.alphaTest?`#define USE_ALPHATEST`:``,n.alphaHash?`#define USE_ALPHAHASH`:``,n.sheen?`#define USE_SHEEN`:``,n.sheenColorMap?`#define USE_SHEEN_COLORMAP`:``,n.sheenRoughnessMap?`#define USE_SHEEN_ROUGHNESSMAP`:``,n.transmission?`#define USE_TRANSMISSION`:``,n.transmissionMap?`#define USE_TRANSMISSIONMAP`:``,n.thicknessMap?`#define USE_THICKNESSMAP`:``,n.vertexTangents&&n.flatShading===!1?`#define USE_TANGENT`:``,n.vertexColors||n.instancingColor?`#define USE_COLOR`:``,n.vertexAlphas||n.batchingColor?`#define USE_COLOR_ALPHA`:``,n.vertexUv1s?`#define USE_UV1`:``,n.vertexUv2s?`#define USE_UV2`:``,n.vertexUv3s?`#define USE_UV3`:``,n.pointsUvs?`#define USE_POINTS_UV`:``,n.gradientMap?`#define USE_GRADIENTMAP`:``,n.flatShading?`#define FLAT_SHADED`:``,n.doubleSided?`#define DOUBLE_SIDED`:``,n.flipSided?`#define FLIP_SIDED`:``,n.shadowMapEnabled?`#define USE_SHADOWMAP`:``,n.shadowMapEnabled?`#define `+c:``,n.premultipliedAlpha?`#define PREMULTIPLIED_ALPHA`:``,n.decodeVideoTexture?`#define DECODE_VIDEO_TEXTURE`:``,n.decodeVideoTextureEmissive?`#define DECODE_VIDEO_TEXTURE_EMISSIVE`:``,n.logarithmicDepthBuffer?`#define USE_LOGARITHMIC_DEPTH_BUFFER`:``,n.reversedDepthBuffer?`#define USE_REVERSED_DEPTH_BUFFER`:``,`uniform mat4 viewMatrix;`,`uniform vec3 cameraPosition;`,`uniform bool isOrthographic;`,n.toneMapping===0?``:`#define TONE_MAPPING`,n.toneMapping===0?``:No.tonemapping_pars_fragment,n.toneMapping===0?``:zc(`toneMapping`,n.toneMapping),n.dithering?`#define DITHERING`:``,n.opaque?`#define OPAQUE`:``,No.colorspace_pars_fragment,Lc(`linearToOutputTexel`,n.outputColorSpace),Vc(),n.useDepthPacking?`#define DEPTH_PACKING `+n.depthPacking:``,`
`].filter(Gc).join(`
`)),o=Yc(o),o=Kc(o,n),o=qc(o,n),s=Yc(s),s=Kc(s,n),s=qc(s,n),o=Qc(o),s=Qc(s),n.isRawShaderMaterial!==!0&&(_=`#version 300 es
`,h=[f,`#define attribute in`,`#define varying out`,`#define texture2D texture`].join(`
`)+`
`+h,g=[`#define varying in`,n.glslVersion===`300 es`?``:`layout(location = 0) out highp vec4 pc_fragColor;`,n.glslVersion===`300 es`?``:`#define gl_FragColor pc_fragColor`,`#define gl_FragDepthEXT gl_FragDepth`,`#define texture2D texture`,`#define textureCube texture`,`#define texture2DProj textureProj`,`#define texture2DLodEXT textureLod`,`#define texture2DProjLodEXT textureProjLod`,`#define textureCubeLodEXT textureLod`,`#define texture2DGradEXT textureGrad`,`#define texture2DProjGradEXT textureProjGrad`,`#define textureCubeGradEXT textureGrad`].join(`
`)+`
`+g);let v=_+h+o,y=_+g+s,b=Ac(i,i.VERTEX_SHADER,v),x=Ac(i,i.FRAGMENT_SHADER,y);i.attachShader(m,b),i.attachShader(m,x),n.index0AttributeName===void 0?n.hasPositionAttribute===!0&&i.bindAttribLocation(m,0,`position`):i.bindAttribLocation(m,0,n.index0AttributeName),i.linkProgram(m);function S(t){if(e.debug.checkShaderErrors){let n=i.getProgramInfoLog(m)||``,r=i.getShaderInfoLog(b)||``,a=i.getShaderInfoLog(x)||``,o=n.trim(),s=r.trim(),c=a.trim(),l=!0,u=!0;if(i.getProgramParameter(m,i.LINK_STATUS)===!1){if(l=!1,typeof e.debug.onShaderError==`function`)e.debug.onShaderError(i,m,b,x);else{let e=Ic(i,b,`vertex`),n=Ic(i,x,`fragment`);z(`WebGLProgram: Shader Error `+i.getError()+` - VALIDATE_STATUS `+i.getProgramParameter(m,i.VALIDATE_STATUS)+`

Material Name: `+t.name+`
Material Type: `+t.type+`

Program Info Log: `+o+`
`+e+`
`+n)}}else o===``?(s===``||c===``)&&(u=!1):R(`WebGLProgram: Program Info Log:`,o);u&&(t.diagnostics={runnable:l,programLog:o,vertexShader:{log:s,prefix:h},fragmentShader:{log:c,prefix:g}})}i.deleteShader(b),i.deleteShader(x),C=new kc(i,m),w=Wc(i,m)}let C;this.getUniforms=function(){return C===void 0&&S(this),C};let w;this.getAttributes=function(){return w===void 0&&S(this),w};let T=n.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return T===!1&&(T=i.getProgramParameter(m,jc)),T},this.destroy=function(){r.releaseStatesOfProgram(this),i.deleteProgram(m),this.program=void 0},this.type=n.shaderType,this.name=n.shaderName,this.id=Mc++,this.cacheKey=t,this.usedTimes=1,this.program=m,this.vertexShader=b,this.fragmentShader=x,this}var cl=0,ll=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e,t,n){let r=this._getShaderCacheForMaterial(e);return r.has(t)===!1&&(r.add(t),t.usedTimes++),r.has(n)===!1&&(r.add(n),n.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let e of t)e.usedTimes--,e.usedTimes===0&&this.shaderCache.delete(e.code);return this.materialCache.delete(e),this}getVertexShaderStage(e){return this._getShaderStage(e.vertexShader)}getFragmentShaderStage(e){return this._getShaderStage(e.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,n=t.get(e);return n===void 0&&(n=new Set,t.set(e,n)),n}_getShaderStage(e){let t=this.shaderCache,n=t.get(e);return n===void 0&&(n=new ul(e),t.set(e,n)),n}},ul=class{constructor(e){this.id=cl++,this.code=e,this.usedTimes=0}};function dl(e){return e===1030||e===37490||e===36285}function fl(e,t,n,r,i,a){let o=new Ye,s=new ll,c=new Set,l=[],u=new Map,d=r.logarithmicDepthBuffer,f={MeshDepthMaterial:`depth`,MeshDistanceMaterial:`distance`,MeshNormalMaterial:`normal`,MeshBasicMaterial:`basic`,MeshLambertMaterial:`lambert`,MeshPhongMaterial:`phong`,MeshToonMaterial:`toon`,MeshStandardMaterial:`physical`,MeshPhysicalMaterial:`physical`,MeshMatcapMaterial:`matcap`,LineBasicMaterial:`basic`,LineDashedMaterial:`dashed`,PointsMaterial:`points`,ShadowMaterial:`shadow`,SpriteMaterial:`sprite`};function p(e){return c.add(e),e===0?`uv`:`uv${e}`}function m(i,o,l,u,m,h){let g=u.fog,_=m.geometry,v=i.isMeshStandardMaterial||i.isMeshLambertMaterial||i.isMeshPhongMaterial?u.environment:null,y=i.isMeshStandardMaterial||i.isMeshLambertMaterial&&!i.envMap||i.isMeshPhongMaterial&&!i.envMap,b=t.get(i.envMap||v,y),x=f[i.type],S=r.precision;i.precision!==null&&(S=r.getMaxPrecision(i.precision),S!==i.precision&&R(`WebGLProgram.getParameters:`,i.precision,`not supported, using`,S,`instead.`));let C=_.morphAttributes.position||_.morphAttributes.normal||_.morphAttributes.color,w=C===void 0?0:C.length,T=0;_.morphAttributes.position!==void 0&&(T=1),_.morphAttributes.normal!==void 0&&(T=2),_.morphAttributes.color!==void 0&&(T=3);let E,D,O,k;if(x){let e=Go[x];E=e.vertexShader,D=e.fragmentShader}else{E=i.vertexShader,D=i.fragmentShader;let e=s.getVertexShaderStage(i),t=s.getFragmentShaderStage(i);s.update(i,e,t),O=e.id,k=t.id}let A=e.getRenderTarget(),ee=e.state.buffers.depth.getReversed(),j=m.isInstancedMesh===!0,M=m.isBatchedMesh===!0,N=!!i.map,P=!!i.matcap,te=!!b,F=te&&b.isPMREMTexture===!0,I=!!i.aoMap,ne=!!i.lightMap,re=!!i.bumpMap&&i.wireframe===!1,ie=!!i.normalMap,L=!!i.displacementMap,z=!!i.emissiveMap,B=!!i.metalnessMap,ae=!!i.roughnessMap,oe=i.anisotropy>0,se=i.clearcoat>0,ce=i.diffuseRoughness>0,le=i.dispersion>0,ue=i.retroreflectivity>0,de=i.iridescence>0,V=i.sheen>0,fe=i.transmission>0,pe=oe&&!!i.anisotropyMap,me=se&&!!i.clearcoatMap,he=se&&!!i.clearcoatNormalMap,ge=se&&!!i.clearcoatRoughnessMap,_e=ce&&!!i.diffuseRoughnessMap,H=de&&!!i.iridescenceMap,ve=de&&!!i.iridescenceThicknessMap,U=V&&!!i.sheenColorMap,ye=V&&!!i.sheenRoughnessMap,be=!!i.specularMap,W=!!i.specularColorMap,xe=!!i.specularIntensityMap,Se=fe&&!!i.transmissionMap,Ce=fe&&!!i.thicknessMap,we=!!i.gradientMap,Ee=!!i.alphaMap,De=i.alphaTest>0,Oe=!!i.alphaHash,ke=!!i.extensions,Ae=0;i.toneMapped&&(A===null||A.isXRRenderTarget===!0)&&(Ae=e.toneMapping);let je=F?b.isCompressedCubeTexture?b.image[0].mipmaps:b.mipmaps:null,Me={shaderID:x,shaderType:i.type,shaderName:i.name,vertexShader:E,fragmentShader:D,defines:i.defines,customVertexShaderID:O,customFragmentShaderID:k,isRawShaderMaterial:i.isRawShaderMaterial===!0,glslVersion:i.glslVersion,precision:S,batching:M,batchingColor:M&&m._colorsTexture!==null,instancing:j,instancingColor:j&&m.instanceColor!==null,instancingMorph:j&&m.morphTexture!==null,outputColorSpace:A===null?e.outputColorSpace:A.isXRRenderTarget===!0?A.texture.colorSpace:Te.workingColorSpace,alphaToCoverage:!!i.alphaToCoverage,map:N,matcap:P,envMap:te,envMapMode:te&&b.mapping,envMapPMREM:F,envMapMaxLod:F?je.length-1:null,envMapSize:F?je[0].width:null,aoMap:I,lightMap:ne,bumpMap:re,normalMap:ie,displacementMap:L,emissiveMap:z,normalMapObjectSpace:ie&&i.normalMapType===1,normalMapTangentSpace:ie&&i.normalMapType===0,packedNormalMap:ie&&i.normalMapType===0&&dl(i.normalMap.format),metalnessMap:B,roughnessMap:ae,anisotropy:oe,anisotropyMap:pe,clearcoat:se,clearcoatMap:me,clearcoatNormalMap:he,clearcoatRoughnessMap:ge,diffuseRoughness:ce,diffuseRoughnessMap:_e,dispersion:le,retroreflection:ue,iridescence:de,iridescenceMap:H,iridescenceThicknessMap:ve,sheen:V,sheenColorMap:U,sheenRoughnessMap:ye,specularMap:be,specularColorMap:W,specularIntensityMap:xe,transmission:fe,transmissionMap:Se,thicknessMap:Ce,gradientMap:we,opaque:i.transparent===!1&&i.blending===1&&i.alphaToCoverage===!1,alphaMap:Ee,alphaTest:De,alphaHash:Oe,combine:i.combine,mapUv:N&&p(i.map.channel),aoMapUv:I&&p(i.aoMap.channel),lightMapUv:ne&&p(i.lightMap.channel),bumpMapUv:re&&p(i.bumpMap.channel),normalMapUv:ie&&p(i.normalMap.channel),displacementMapUv:L&&p(i.displacementMap.channel),emissiveMapUv:z&&p(i.emissiveMap.channel),metalnessMapUv:B&&p(i.metalnessMap.channel),roughnessMapUv:ae&&p(i.roughnessMap.channel),anisotropyMapUv:pe&&p(i.anisotropyMap.channel),clearcoatMapUv:me&&p(i.clearcoatMap.channel),clearcoatNormalMapUv:he&&p(i.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:ge&&p(i.clearcoatRoughnessMap.channel),diffuseRoughnessMapUv:_e&&p(i.diffuseRoughnessMap.channel),iridescenceMapUv:H&&p(i.iridescenceMap.channel),iridescenceThicknessMapUv:ve&&p(i.iridescenceThicknessMap.channel),sheenColorMapUv:U&&p(i.sheenColorMap.channel),sheenRoughnessMapUv:ye&&p(i.sheenRoughnessMap.channel),specularMapUv:be&&p(i.specularMap.channel),specularColorMapUv:W&&p(i.specularColorMap.channel),specularIntensityMapUv:xe&&p(i.specularIntensityMap.channel),transmissionMapUv:Se&&p(i.transmissionMap.channel),thicknessMapUv:Ce&&p(i.thicknessMap.channel),alphaMapUv:Ee&&p(i.alphaMap.channel),vertexTangents:!!_.attributes.tangent&&(ie||oe),vertexNormals:!!_.attributes.normal,vertexColors:i.vertexColors,vertexAlphas:i.vertexColors===!0&&!!_.attributes.color&&_.attributes.color.itemSize===4,pointsUvs:m.isPoints===!0&&!!_.attributes.uv&&(N||Ee),fog:!!g,useFog:i.fog===!0,fogExp2:!!g&&g.isFogExp2,flatShading:i.wireframe===!1&&(i.flatShading===!0||_.attributes.normal===void 0&&ie===!1&&(i.isMeshLambertMaterial||i.isMeshPhongMaterial||i.isMeshStandardMaterial||i.isMeshPhysicalMaterial)),sizeAttenuation:i.sizeAttenuation===!0,logarithmicDepthBuffer:d,reversedDepthBuffer:ee,skinning:m.isSkinnedMesh===!0,hasPositionAttribute:_.attributes.position!==void 0,morphTargets:_.morphAttributes.position!==void 0,morphNormals:_.morphAttributes.normal!==void 0,morphColors:_.morphAttributes.color!==void 0,morphTargetsCount:w,morphTextureStride:T,numSunLights:o.sun.length,numDirLights:o.directional.length,numPointLights:o.point.length,numSpotLights:o.spot.length,numSpotLightMaps:o.spotLightMap.length,numRectAreaLights:o.rectArea.length,numHemiLights:o.hemi.length,numSunLightShadows:o.sunShadowMap.length,numDirLightShadows:o.directionalShadowMap.length,numPointLightShadows:o.pointShadowMap.length,numSpotLightShadows:o.spotShadowMap.length,numSpotLightShadowsWithMaps:o.numSpotLightShadowsWithMaps,numLightProbeGrids:h.filter(e=>e.texture!==null).length,numClippingPlanes:a.numPlanes,numClipIntersection:a.numIntersection,dithering:i.dithering,shadowMapEnabled:e.shadowMap.enabled&&l.length>0,shadowMapType:e.shadowMap.type,toneMapping:Ae,decodeVideoTexture:N&&i.map.isVideoTexture===!0&&Te.getTransfer(i.map.colorSpace)===`srgb`,decodeVideoTextureEmissive:z&&i.emissiveMap.isVideoTexture===!0&&Te.getTransfer(i.emissiveMap.colorSpace)===`srgb`,premultipliedAlpha:i.premultipliedAlpha,doubleSided:i.side===2,flipSided:i.side===1,useDepthPacking:i.depthPacking>=0,depthPacking:i.depthPacking||0,index0AttributeName:i.index0AttributeName,extensionClipCullDistance:ke&&i.extensions.clipCullDistance===!0&&n.has(`WEBGL_clip_cull_distance`),extensionMultiDraw:(ke&&i.extensions.multiDraw===!0||M)&&n.has(`WEBGL_multi_draw`),rendererExtensionParallelShaderCompile:n.has(`KHR_parallel_shader_compile`),customProgramCacheKey:i.customProgramCacheKey()};return Me.vertexUv1s=c.has(1),Me.vertexUv2s=c.has(2),Me.vertexUv3s=c.has(3),c.clear(),Me}function h(e){let t=[];if(e.shaderID?t.push(e.shaderID):(t.push(e.customVertexShaderID),t.push(e.customFragmentShaderID)),e.defines!==void 0)for(let n in e.defines)t.push(n),t.push(e.defines[n]);return e.isRawShaderMaterial===!1&&(g(t,e),_(t,e)),t.push(e.customProgramCacheKey),t.join()}function g(e,t){e.push(t.precision),e.push(t.outputColorSpace),e.push(t.envMapMode),e.push(t.envMapPMREM),e.push(t.envMapMaxLod),e.push(t.envMapSize),e.push(t.mapUv),e.push(t.alphaMapUv),e.push(t.lightMapUv),e.push(t.aoMapUv),e.push(t.bumpMapUv),e.push(t.normalMapUv),e.push(t.displacementMapUv),e.push(t.emissiveMapUv),e.push(t.metalnessMapUv),e.push(t.roughnessMapUv),e.push(t.anisotropyMapUv),e.push(t.clearcoatMapUv),e.push(t.clearcoatNormalMapUv),e.push(t.clearcoatRoughnessMapUv),e.push(t.diffuseRoughnessMapUv),e.push(t.iridescenceMapUv),e.push(t.iridescenceThicknessMapUv),e.push(t.sheenColorMapUv),e.push(t.sheenRoughnessMapUv),e.push(t.specularMapUv),e.push(t.specularColorMapUv),e.push(t.specularIntensityMapUv),e.push(t.transmissionMapUv),e.push(t.thicknessMapUv),e.push(t.combine),e.push(t.fogExp2),e.push(t.sizeAttenuation),e.push(t.morphTargetsCount),e.push(t.numSunLights),e.push(t.numDirLights),e.push(t.numPointLights),e.push(t.numSpotLights),e.push(t.numSpotLightMaps),e.push(t.numHemiLights),e.push(t.numRectAreaLights),e.push(t.numSunLightShadows),e.push(t.numDirLightShadows),e.push(t.numPointLightShadows),e.push(t.numSpotLightShadows),e.push(t.numSpotLightShadowsWithMaps),e.push(t.numLightProbeGrids),e.push(t.shadowMapType),e.push(t.toneMapping),e.push(t.numClippingPlanes),e.push(t.numClipIntersection),e.push(t.depthPacking)}function _(e,t){o.disableAll(),t.instancing&&o.enable(0),t.instancingColor&&o.enable(1),t.instancingMorph&&o.enable(2),t.matcap&&o.enable(3),t.envMap&&o.enable(4),t.normalMapObjectSpace&&o.enable(5),t.normalMapTangentSpace&&o.enable(6),t.clearcoat&&o.enable(7),t.iridescence&&o.enable(8),t.alphaTest&&o.enable(9),t.vertexColors&&o.enable(10),t.vertexAlphas&&o.enable(11),t.vertexUv1s&&o.enable(12),t.vertexUv2s&&o.enable(13),t.vertexUv3s&&o.enable(14),t.vertexTangents&&o.enable(15),t.anisotropy&&o.enable(16),t.alphaHash&&o.enable(17),t.batching&&o.enable(18),t.dispersion&&o.enable(19),t.retroreflection&&o.enable(24),t.diffuseRoughness&&o.enable(25),t.batchingColor&&o.enable(20),t.gradientMap&&o.enable(21),t.packedNormalMap&&o.enable(22),t.vertexNormals&&o.enable(23),e.push(o.mask),o.disableAll(),t.fog&&o.enable(0),t.useFog&&o.enable(1),t.flatShading&&o.enable(2),t.logarithmicDepthBuffer&&o.enable(3),t.reversedDepthBuffer&&o.enable(4),t.skinning&&o.enable(5),t.morphTargets&&o.enable(6),t.morphNormals&&o.enable(7),t.morphColors&&o.enable(8),t.premultipliedAlpha&&o.enable(9),t.shadowMapEnabled&&o.enable(10),t.doubleSided&&o.enable(11),t.flipSided&&o.enable(12),t.useDepthPacking&&o.enable(13),t.dithering&&o.enable(14),t.transmission&&o.enable(15),t.sheen&&o.enable(16),t.opaque&&o.enable(17),t.pointsUvs&&o.enable(18),t.decodeVideoTexture&&o.enable(19),t.decodeVideoTextureEmissive&&o.enable(20),t.alphaToCoverage&&o.enable(21),t.numLightProbeGrids>0&&o.enable(22),t.hasPositionAttribute&&o.enable(23),e.push(o.mask)}function v(e){let t=f[e.type],n;if(t){let e=Go[t];n=ca.clone(e.uniforms)}else n=e.uniforms;return n}function y(t,n){let r=u.get(n);return r===void 0?(r=new sl(e,n,t,i),l.push(r),u.set(n,r)):++r.usedTimes,r}function b(e){if(--e.usedTimes===0){let t=l.indexOf(e);l[t]=l[l.length-1],l.pop(),u.delete(e.cacheKey),e.destroy()}}function x(e){s.remove(e)}function S(){s.dispose()}return{getParameters:m,getProgramCacheKey:h,getUniforms:v,acquireProgram:y,releaseProgram:b,releaseShaderCache:x,programs:l,dispose:S}}function pl(){let e=new WeakMap;function t(t){return e.has(t)}function n(t){let n=e.get(t);return n===void 0&&(n={},e.set(t,n)),n}function r(t){e.delete(t)}function i(t,n,r){e.get(t)[n]=r}function a(){e=new WeakMap}return{has:t,get:n,remove:r,update:i,dispose:a}}function ml(e,t){return e.groupOrder===t.groupOrder?e.renderOrder===t.renderOrder?e.material.id===t.material.id?e.materialVariant===t.materialVariant?e.z===t.z?e.id-t.id:e.z-t.z:e.materialVariant-t.materialVariant:e.material.id-t.material.id:e.renderOrder-t.renderOrder:e.groupOrder-t.groupOrder}function hl(e,t){return e.groupOrder===t.groupOrder?e.renderOrder===t.renderOrder?e.z===t.z?e.id-t.id:t.z-e.z:e.renderOrder-t.renderOrder:e.groupOrder-t.groupOrder}function gl(){let e=[],t=0,n=[],r=[],i=[];function a(){t=0,n.length=0,r.length=0,i.length=0}function o(e){let t=0;return e.isInstancedMesh&&(t+=2),e.isSkinnedMesh&&(t+=1),t}function s(n,r,i,a,s,c){let l=e[t];return l===void 0?(l={id:n.id,object:n,geometry:r,material:i,materialVariant:o(n),groupOrder:a,renderOrder:n.renderOrder,z:s,group:c},e[t]=l):(l.id=n.id,l.object=n,l.geometry=r,l.material=i,l.materialVariant=o(n),l.groupOrder=a,l.renderOrder=n.renderOrder,l.z=s,l.group=c),t++,l}function c(e,t,a,o,c,l,u){u.reversedDepth===!0&&(c=-c);let d=s(e,t,a,o,c,l);a.transmission>0?r.push(d):a.transparent===!0?i.push(d):n.push(d)}function l(e,t,a,o,c,l){let u=s(e,t,a,o,c,l);a.transmission>0?r.unshift(u):a.transparent===!0?i.unshift(u):n.unshift(u)}function u(e,t){n.length>1&&n.sort(e||ml),r.length>1&&r.sort(t||hl),i.length>1&&i.sort(t||hl)}function d(){for(let n=t,r=e.length;n<r;n++){let t=e[n];if(t.id===null)break;t.id=null,t.object=null,t.geometry=null,t.material=null,t.group=null}}return{opaque:n,transmissive:r,transparent:i,init:a,push:c,unshift:l,finish:d,sort:u}}function _l(){let e=new WeakMap;function t(t,n){let r=e.get(t),i;return r===void 0?(i=new gl,e.set(t,[i])):n>=r.length?(i=new gl,r.push(i)):i=r[n],i}function n(){e=new WeakMap}return{get:t,dispose:n}}function vl(){let e={};return{get:function(t){if(e[t.id]!==void 0)return e[t.id];let n;switch(t.type){case`SunLight`:case`DirectionalLight`:n={direction:new U,color:new J};break;case`SpotLight`:n={position:new U,direction:new U,color:new J,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case`PointLight`:n={position:new U,color:new J,distance:0,decay:0};break;case`HemisphereLight`:n={direction:new U,skyColor:new J,groundColor:new J};break;case`RectAreaLight`:n={color:new J,position:new U,halfWidth:new U,halfHeight:new U}}return e[t.id]=n,n}}}function yl(){let e={};return{get:function(t){if(e[t.id]!==void 0)return e[t.id];let n;switch(t.type){case`SunLight`:case`DirectionalLight`:n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new H};break;case`SpotLight`:n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new H};break;case`PointLight`:n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new H,shadowCameraNear:1,shadowCameraFar:1e3}}return e[t.id]=n,n}}}var bl=0;function xl(e,t){return(t.castShadow?2:0)-(e.castShadow?2:0)+ +!!t.map-!!e.map}function Sl(e){let t=new vl,n=yl(),r={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1},ambient:[0,0,0],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0},i=new U,a=new ze,o=new ze;function s(i){let a=0,o=0,s=0,c=0,l=0,u=0,d=0,f=0,p=0,m=0,h=0,g=0,_=0,v=0,y=0,b=0;i.sort(xl);for(let e=0,x=i.length;e<x;e++){let x=i[e],S=x.color,C=x.intensity,w=x.distance,T=null;if(x.shadow&&x.shadow.map&&(T=x.shadow.map.texture.format===1030?x.shadow.map.texture:x.shadow.map.depthTexture||x.shadow.map.texture),x.isAmbientLight)a+=S.r*C,o+=S.g*C,s+=S.b*C;else if(x.isSunLight){let e=t.get(x);if(e.color.copy(x.color).multiplyScalar(x.intensity),x.castShadow){let e=x.shadow,t=n.get(x);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize.copy(e.mapSize).multiply(e.getFrameExtents()),r.sunShadow[l]=t,r.sunShadowMap[l]=T;let i=e.getViewportCount();for(let t=0;t<i;t++)r.sunShadowMatrix[u+t]=e.getMatrix(t),r.sunShadowCascade[u+t]=e._cascadeData[t];u+=i,l++}r.sun[c]=e,c++}else if(x.isDirectionalLight){let e=t.get(x);if(e.color.copy(x.color).multiplyScalar(x.intensity),x.castShadow){let e=x.shadow,t=n.get(x);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize=e.mapSize,r.directionalShadow[d]=t,r.directionalShadowMap[d]=T,r.directionalShadowMatrix[d]=x.shadow.matrix,g++}r.directional[d]=e,d++}else if(x.isSpotLight){let e=t.get(x);e.position.setFromMatrixPosition(x.matrixWorld),e.color.copy(S).multiplyScalar(C),e.distance=w,e.coneCos=Math.cos(x.angle),e.penumbraCos=Math.cos(x.angle*(1-x.penumbra)),e.decay=x.decay,r.spot[p]=e;let i=x.shadow;if(x.map&&(r.spotLightMap[y]=x.map,y++,i.updateMatrices(x),x.castShadow&&b++),r.spotLightMatrix[p]=i.matrix,x.castShadow){let e=n.get(x);e.shadowIntensity=i.intensity,e.shadowBias=i.bias,e.shadowNormalBias=i.normalBias,e.shadowRadius=i.radius,e.shadowMapSize=i.mapSize,r.spotShadow[p]=e,r.spotShadowMap[p]=T,v++}p++}else if(x.isRectAreaLight){let e=t.get(x);e.color.copy(S).multiplyScalar(C),e.halfWidth.set(x.width*.5,0,0),e.halfHeight.set(0,x.height*.5,0),r.rectArea[m]=e,m++}else if(x.isPointLight){let e=t.get(x);if(e.color.copy(x.color).multiplyScalar(x.intensity),e.distance=x.distance,e.decay=x.decay,x.castShadow){let e=x.shadow,t=n.get(x);t.shadowIntensity=e.intensity,t.shadowBias=e.bias,t.shadowNormalBias=e.normalBias,t.shadowRadius=e.radius,t.shadowMapSize=e.mapSize,t.shadowCameraNear=e.camera.near,t.shadowCameraFar=e.camera.far,r.pointShadow[f]=t,r.pointShadowMap[f]=T,r.pointShadowMatrix[f]=x.shadow.matrix,_++}r.point[f]=e,f++}else if(x.isHemisphereLight){let e=t.get(x);e.skyColor.copy(x.color).multiplyScalar(C),e.groundColor.copy(x.groundColor).multiplyScalar(C),r.hemi[h]=e,h++}}m>0&&(e.has(`OES_texture_float_linear`)===!0?(r.rectAreaLTC1=Y.LTC_FLOAT_1,r.rectAreaLTC2=Y.LTC_FLOAT_2):(r.rectAreaLTC1=Y.LTC_HALF_1,r.rectAreaLTC2=Y.LTC_HALF_2)),r.ambient[0]=a,r.ambient[1]=o,r.ambient[2]=s;let x=r.hash;(x.sunLength!==c||x.directionalLength!==d||x.pointLength!==f||x.spotLength!==p||x.rectAreaLength!==m||x.hemiLength!==h||x.numSunShadows!==l||x.numDirectionalShadows!==g||x.numPointShadows!==_||x.numSpotShadows!==v||x.numSpotMaps!==y)&&(r.sun.length=c,r.directional.length=d,r.spot.length=p,r.rectArea.length=m,r.point.length=f,r.hemi.length=h,r.sunShadow.length=l,r.sunShadowMap.length=l,r.sunShadowMatrix.length=u,r.sunShadowCascade.length=u,r.directionalShadow.length=g,r.directionalShadowMap.length=g,r.directionalShadowMatrix.length=g,r.pointShadow.length=_,r.pointShadowMap.length=_,r.pointShadowMatrix.length=_,r.spotShadow.length=v,r.spotShadowMap.length=v,r.spotLightMatrix.length=v+y-b,r.spotLightMap.length=y,r.numSpotLightShadowsWithMaps=b,x.sunLength=c,x.directionalLength=d,x.pointLength=f,x.spotLength=p,x.rectAreaLength=m,x.hemiLength=h,x.numSunShadows=l,x.numDirectionalShadows=g,x.numPointShadows=_,x.numSpotShadows=v,x.numSpotMaps=y,r.version=bl++)}function c(e,t){let n=0,s=0,c=0,l=0,u=0,d=0,f=t.matrixWorldInverse;for(let t=0,p=e.length;t<p;t++){let p=e[t];if(p.isSunLight){let e=r.sun[n];e.direction.setFromMatrixPosition(p.matrixWorld),e.direction.transformDirection(f),n++}else if(p.isDirectionalLight){let e=r.directional[s];e.direction.setFromMatrixPosition(p.matrixWorld),i.setFromMatrixPosition(p.target.matrixWorld),e.direction.sub(i),e.direction.transformDirection(f),s++}else if(p.isSpotLight){let e=r.spot[l];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),e.direction.setFromMatrixPosition(p.matrixWorld),i.setFromMatrixPosition(p.target.matrixWorld),e.direction.sub(i),e.direction.transformDirection(f),l++}else if(p.isRectAreaLight){let e=r.rectArea[u];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),o.identity(),a.copy(p.matrixWorld),a.premultiply(f),o.extractRotation(a),e.halfWidth.set(p.width*.5,0,0),e.halfHeight.set(0,p.height*.5,0),e.halfWidth.applyMatrix4(o),e.halfHeight.applyMatrix4(o),u++}else if(p.isPointLight){let e=r.point[c];e.position.setFromMatrixPosition(p.matrixWorld),e.position.applyMatrix4(f),c++}else if(p.isHemisphereLight){let e=r.hemi[d];e.direction.setFromMatrixPosition(p.matrixWorld),e.direction.transformDirection(f),d++}}}return{setup:s,setupView:c,state:r}}function Cl(e){let t=new Sl(e),n=[],r=[],i=[];function a(e){u.camera=e,n.length=0,r.length=0,i.length=0}function o(e){e.isLightProbeGrid?i.push(e):n.push(e)}function s(e){r.push(e)}function c(){t.setup(n),i.sort((e,t)=>e.priority-t.priority||e.id-t.id)}function l(e){t.setupView(n,e)}let u={lightsArray:n,shadowsArray:r,lightProbeGridArray:i,camera:null,lights:t,transmissionRenderTarget:{},textureUnits:0};return{init:a,state:u,setupLights:c,setupLightsView:l,pushLight:o,pushShadow:s}}function wl(e){let t=new WeakMap;function n(n,r=0){let i=t.get(n),a;return i===void 0?(a=new Cl(e),t.set(n,[a])):r>=i.length?(a=new Cl(e),i.push(a)):a=i[r],a}function r(){t=new WeakMap}return{get:n,dispose:r}}var Tl=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,El=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = textureLod( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution, 0.0 ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = textureLod( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution, 0.0 ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,Dl=[new U(1,0,0),new U(-1,0,0),new U(0,1,0),new U(0,-1,0),new U(0,0,1),new U(0,0,-1)],Ol=[new U(0,-1,0),new U(0,-1,0),new U(0,0,1),new U(0,0,-1),new U(0,-1,0),new U(0,-1,0)],kl=new ze,Al=new U,jl=new U;function Ml(e,t,n){let i=new pr,o=new H,s=new H,c=new Fe,f=new ha,p=new ga,m={},h=n.maxTextureSize,_={0:1,1:0,2:2},v=new da({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new H},radius:{value:4}},vertexShader:Tl,fragmentShader:El}),y=v.clone();y.defines.HORIZONTAL_PASS=1;let x=new xn;x.setAttribute(`position`,new rn(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let S=new Zn(x,v),C=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=1;let w=this.type;this.render=function(t,n,f){if(C.enabled===!1||C.autoUpdate===!1&&C.needsUpdate===!1||t.length===0)return;this.type===2&&(R(`WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.`),this.type=1);let p=e.getRenderTarget(),m=e.getActiveCubeFace(),_=e.getActiveMipmapLevel(),v=e.state;v.setBlending(0),v.buffers.depth.getReversed()===!0?v.buffers.color.setClear(0,0,0,0):v.buffers.color.setClear(1,1,1,1),v.buffers.depth.setTest(!0),v.setScissorTest(!1);let y=w!==this.type;y&&n.traverse(function(e){e.material&&(Array.isArray(e.material)?e.material.forEach(e=>e.needsUpdate=!0):e.material.needsUpdate=!0)});for(let p=0,m=t.length;p<m;p++){let m=t[p],_=m.shadow;if(_===void 0){R(`WebGLShadowMap:`,m,`has no shadow.`);continue}if(_.autoUpdate===!1&&_.needsUpdate===!1)continue;o.copy(_.mapSize);let x=_.getFrameExtents();o.multiply(x),s.copy(_.mapSize),(o.x>h||o.y>h)&&(o.x>h&&(s.x=Math.floor(h/x.x),o.x=s.x*x.x,_.mapSize.x=s.x),o.y>h&&(s.y=Math.floor(h/x.y),o.y=s.y*x.y,_.mapSize.y=s.y));let S=e.state.buffers.depth.getReversed();if(_.camera._reversedDepth=S,_.map===null||y===!0){if(_.map!==null&&(_.map.depthTexture!==null&&(_.map.depthTexture.dispose(),_.map.depthTexture=null),_.map.dispose()),this.type===3){if(m.isPointLight){R(`WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.`);continue}_.map=new Le(o.x,o.y,{format:b,type:d,minFilter:a,magFilter:a,generateMipmaps:!1}),_.map.texture.name=m.name+`.shadowMap`,_.map.depthTexture=new Tr(o.x,o.y,u),_.map.depthTexture.name=m.name+`.shadowMapDepth`,_.map.depthTexture.format=g,_.map.depthTexture.compareFunction=null,_.map.depthTexture.minFilter=r,_.map.depthTexture.magFilter=r}else m.isPointLight?(_.map=new Po(o.x),_.map.depthTexture=new Er(o.x,l)):(_.map=new Le(o.x,o.y),_.map.depthTexture=new Tr(o.x,o.y,l)),_.map.depthTexture.name=m.name+`.shadowMap`,_.map.depthTexture.format=g,this.type===1?(_.map.depthTexture.compareFunction=S?518:515,_.map.depthTexture.minFilter=a,_.map.depthTexture.magFilter=a):(_.map.depthTexture.compareFunction=null,_.map.depthTexture.minFilter=r,_.map.depthTexture.magFilter=r);_.camera.updateProjectionMatrix()}_.map.isWebGLCubeRenderTarget!==!0&&(_.map.width!==o.x||_.map.height!==o.y)&&_.map.setSize(o.x,o.y);let C=_.map.isWebGLCubeRenderTarget?6:_.getViewportCount();m.isPointLight!==!0&&_.updateMatrices(m,f);let w=_.camera.layers.mask&4294967294?_.camera.layers:f.layers;for(let t=0;t<C;t++){let r=_.getCamera(t);if(m.isPointLight){let e=_.camera,n=_.matrix,r=m.distance||e.far;r!==e.far&&(e.far=r,e.updateProjectionMatrix()),Al.setFromMatrixPosition(m.matrixWorld),e.position.copy(Al),jl.copy(e.position),jl.add(Dl[t]),e.up.copy(Ol[t]),e.lookAt(jl),e.updateMatrixWorld(),n.makeTranslation(-Al.x,-Al.y,-Al.z),kl.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),_._frustum.setFromProjectionMatrix(kl,e.coordinateSystem,e.reversedDepth)}if(_.map.isWebGLCubeRenderTarget)e.setRenderTarget(_.map,t),e.clear();else{t===0&&(e.setRenderTarget(_.map),e.clear());let n=_.getViewport(t);c.set(s.x*n.x,s.y*n.y,s.x*n.z,s.y*n.w),v.viewport(c)}i=_.getFrustum(t),D(n,f,r,m,w,this.type)}_.isPointLightShadow!==!0&&this.type===3&&T(_,f),_.needsUpdate=!1}w=this.type,C.needsUpdate=!1,e.setRenderTarget(p,m,_)};function T(n,r){let i=t.update(S);v.defines.VSM_SAMPLES!==n.blurSamples&&(v.defines.VSM_SAMPLES=n.blurSamples,y.defines.VSM_SAMPLES=n.blurSamples,v.needsUpdate=!0,y.needsUpdate=!0),n.mapPass===null?n.mapPass=new Le(o.x,o.y,{format:b,type:d}):(n.mapPass.width!==n.map.width||n.mapPass.height!==n.map.height)&&n.mapPass.setSize(n.map.width,n.map.height),v.uniforms.shadow_pass.value=n.map.depthTexture,v.uniforms.resolution.value.set(n.map.width,n.map.height),v.uniforms.radius.value=n.radius,e.setRenderTarget(n.mapPass),e.clear(),e.renderBufferDirect(r,null,i,v,S,null),y.uniforms.shadow_pass.value=n.mapPass.texture,y.uniforms.resolution.value.set(n.map.width,n.map.height),y.uniforms.radius.value=n.radius,e.setRenderTarget(n.map),e.clear(),e.renderBufferDirect(r,null,i,y,S,null)}function E(t,n,r,i){let a=null,o=r.isPointLight===!0?t.customDistanceMaterial:t.customDepthMaterial;if(o!==void 0)a=o;else if(a=r.isPointLight===!0?p:f,e.localClippingEnabled&&n.clipShadows===!0&&Array.isArray(n.clippingPlanes)&&n.clippingPlanes.length!==0||n.displacementMap&&n.displacementScale!==0||n.alphaMap&&n.alphaTest>0||n.map&&n.alphaTest>0||n.alphaToCoverage===!0){let e=a.uuid,t=n.uuid,r=m[e];r===void 0&&(r={},m[e]=r);let i=r[t];i===void 0&&(i=a.clone(),r[t]=i,n.addEventListener(`dispose`,O)),a=i}if(a.visible=n.visible,a.wireframe=n.wireframe,i===3?a.side=n.shadowSide===null?n.side:n.shadowSide:a.side=n.shadowSide===null?_[n.side]:n.shadowSide,a.alphaMap=n.alphaMap,a.alphaTest=n.alphaToCoverage===!0?.5:n.alphaTest,a.map=n.map,a.clipShadows=n.clipShadows,a.clippingPlanes=n.clippingPlanes,a.clipIntersection=n.clipIntersection,a.displacementMap=n.displacementMap,a.displacementScale=n.displacementScale,a.displacementBias=n.displacementBias,a.wireframeLinewidth=n.wireframeLinewidth,a.linewidth=n.linewidth,r.isPointLight===!0&&a.isMeshDistanceMaterial===!0){let t=e.properties.get(a);t.light=r}return a}function D(n,r,a,o,s,c){if(n.visible===!1)return;if(n.layers.test(s)&&(n.isMesh||n.isLine||n.isPoints)&&(n.castShadow||n.receiveShadow&&c===3)&&(!n.frustumCulled||n.intersectsFrustum(i))){n.modelViewMatrix.multiplyMatrices(a.matrixWorldInverse,n.matrixWorld);let i=t.update(n),s=n.material;if(Array.isArray(s)){let t=i.groups;for(let l=0,u=t.length;l<u;l++){let u=t[l],d=s[u.materialIndex];if(d&&d.visible){let t=E(n,d,o,c);n.onBeforeShadow(e,n,r,a,i,t,u),e.renderBufferDirect(a,null,i,t,n,u),n.onAfterShadow(e,n,r,a,i,t,u)}}}else if(s.visible){let t=E(n,s,o,c);n.onBeforeShadow(e,n,r,a,i,t,null),e.renderBufferDirect(a,null,i,t,n,null),n.onAfterShadow(e,n,r,a,i,t,null)}}let l=n.children;for(let e=0,t=l.length;e<t;e++)D(l[e],r,a,o,s,c)}function O(e){e.target.removeEventListener(`dispose`,O);for(let t in m){let n=m[t],r=e.target.uuid;r in n&&(n[r].dispose(),delete n[r])}}}function Nl(e,t){function n(){let t=!1,n=new Fe,r=null,i=new Fe(0,0,0,0);return{setMask:function(n){r!==n&&!t&&(e.colorMask(n,n,n,n),r=n)},setLocked:function(e){t=e},setClear:function(t,r,a,o,s){s===!0&&(t*=o,r*=o,a*=o),n.set(t,r,a,o),i.equals(n)===!1&&(e.clearColor(t,r,a,o),i.copy(n))},reset:function(){t=!1,r=null,i.set(-1,0,0,0)}}}function r(){let n=!1,r=!1,i=null,a=null,o=null;return{setReversed:function(e){if(r!==e){let n=t.get(`EXT_clip_control`);e?n.clipControlEXT(n.LOWER_LEFT_EXT,n.ZERO_TO_ONE_EXT):n.clipControlEXT(n.LOWER_LEFT_EXT,n.NEGATIVE_ONE_TO_ONE_EXT),r=e;let i=o;o=null,this.setClear(i)}},getReversed:function(){return r},setTest:function(t){t?B(e.DEPTH_TEST):ae(e.DEPTH_TEST)},setMask:function(t){i!==t&&!n&&(e.depthMask(t),i=t)},setFunc:function(t){if(r&&(t=oe[t]),a!==t){switch(t){case 0:e.depthFunc(e.NEVER);break;case 1:e.depthFunc(e.ALWAYS);break;case 2:e.depthFunc(e.LESS);break;case 3:e.depthFunc(e.LEQUAL);break;case 4:e.depthFunc(e.EQUAL);break;case 5:e.depthFunc(e.GEQUAL);break;case 6:e.depthFunc(e.GREATER);break;case 7:e.depthFunc(e.NOTEQUAL);break;default:e.depthFunc(e.LEQUAL)}a=t}},setLocked:function(e){n=e},setClear:function(t){o!==t&&(o=t,r&&(t=1-t),e.clearDepth(t))},reset:function(){n=!1,i=null,a=null,o=null,r=!1}}}function i(){let t=!1,n=null,r=null,i=null,a=null,o=null,s=null,c=null,l=null;return{setTest:function(n){t||(n?B(e.STENCIL_TEST):ae(e.STENCIL_TEST))},setMask:function(r){n!==r&&!t&&(e.stencilMask(r),n=r)},setFunc:function(t,n,o){(r!==t||i!==n||a!==o)&&(e.stencilFunc(t,n,o),r=t,i=n,a=o)},setOp:function(t,n,r){(o!==t||s!==n||c!==r)&&(e.stencilOp(t,n,r),o=t,s=n,c=r)},setLocked:function(e){t=e},setClear:function(t){l!==t&&(e.clearStencil(t),l=t)},reset:function(){t=!1,n=null,r=null,i=null,a=null,o=null,s=null,c=null,l=null}}}let a=new n,o=new r,s=new i,c={},l=new WeakMap,u={},d={},f={},p=new WeakMap,m=[],h=null,g=!1,_=null,v=null,y=null,b=null,x=null,S=null,C=null,w=new J(0,0,0),T=0,E=!1,D=null,O=null,k=null,A=null,ee=null,j=e.getParameter(e.MAX_COMBINED_TEXTURE_IMAGE_UNITS),M=!1,N=0,P=e.getParameter(e.VERSION);P.indexOf(`WebGL`)===-1?P.indexOf(`OpenGL ES`)!==-1&&(N=parseFloat(/^OpenGL ES (\d)/.exec(P)[1]),M=N>=2):(N=parseFloat(/^WebGL (\d)/.exec(P)[1]),M=N>=1);let te=null,F={},I=e.getParameter(e.SCISSOR_BOX),ne=e.getParameter(e.VIEWPORT),re=new Fe().fromArray(I),ie=new Fe().fromArray(ne);function L(t,n,r,i){let a=new Uint8Array(4),o=e.createTexture();e.bindTexture(t,o),e.texParameteri(t,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(t,e.TEXTURE_MAG_FILTER,e.NEAREST);for(let o=0;o<r;o++)t===e.TEXTURE_3D||t===e.TEXTURE_2D_ARRAY?e.texImage3D(n,0,e.RGBA,1,1,i,0,e.RGBA,e.UNSIGNED_BYTE,a):e.texImage2D(n+o,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,a);return o}let R={};R[e.TEXTURE_2D]=L(e.TEXTURE_2D,e.TEXTURE_2D,1),R[e.TEXTURE_CUBE_MAP]=L(e.TEXTURE_CUBE_MAP,e.TEXTURE_CUBE_MAP_POSITIVE_X,6),R[e.TEXTURE_2D_ARRAY]=L(e.TEXTURE_2D_ARRAY,e.TEXTURE_2D_ARRAY,1,1),R[e.TEXTURE_3D]=L(e.TEXTURE_3D,e.TEXTURE_3D,1,1),a.setClear(0,0,0,1),o.setClear(1),s.setClear(0),B(e.DEPTH_TEST),o.setFunc(3),me(!1),he(1),B(e.CULL_FACE),fe(0);function B(t){u[t]!==!0&&(e.enable(t),u[t]=!0)}function ae(t){u[t]!==!1&&(e.disable(t),u[t]=!1)}function se(t,n){return t===e.FRAMEBUFFER?f[e.DRAW_FRAMEBUFFER]===n&&f[e.READ_FRAMEBUFFER]===n?!1:(e.bindFramebuffer(e.FRAMEBUFFER,n),f[e.DRAW_FRAMEBUFFER]=n,f[e.READ_FRAMEBUFFER]=n,!0):f[t]!==n&&(e.bindFramebuffer(t,n),f[t]=n,!0)}function ce(t){return t===e.FRAMEBUFFER&&(t=e.DRAW_FRAMEBUFFER),f[t]||null}function le(t,n){let r=m,i=!1;if(t){r=p.get(n),r===void 0&&(r=[],p.set(n,r));let a=t.textures;if(r.length!==a.length||r[0]!==e.COLOR_ATTACHMENT0){for(let t=0,n=a.length;t<n;t++)r[t]=e.COLOR_ATTACHMENT0+t;r.length=a.length,i=!0}}else r[0]!==e.BACK&&(r[0]=e.BACK,i=!0);i&&e.drawBuffers(r)}function ue(t){return h!==t&&(e.useProgram(t),h=t,!0)}let de={100:e.FUNC_ADD,101:e.FUNC_SUBTRACT,102:e.FUNC_REVERSE_SUBTRACT};de[103]=e.MIN,de[104]=e.MAX;let V={200:e.ZERO,201:e.ONE,202:e.SRC_COLOR,204:e.SRC_ALPHA,210:e.SRC_ALPHA_SATURATE,208:e.DST_COLOR,206:e.DST_ALPHA,203:e.ONE_MINUS_SRC_COLOR,205:e.ONE_MINUS_SRC_ALPHA,209:e.ONE_MINUS_DST_COLOR,207:e.ONE_MINUS_DST_ALPHA,211:e.CONSTANT_COLOR,212:e.ONE_MINUS_CONSTANT_COLOR,213:e.CONSTANT_ALPHA,214:e.ONE_MINUS_CONSTANT_ALPHA};function fe(t,n,r,i,a,o,s,c,l,u){if(t===0)g===!0&&(ae(e.BLEND),g=!1);else if(g===!1&&(B(e.BLEND),g=!0),t!==5){if(t!==_||u!==E){if((v!==100||x!==100)&&(e.blendEquation(e.FUNC_ADD),v=100,x=100),u)switch(t){case 1:e.blendFuncSeparate(e.ONE,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);break;case 2:e.blendFunc(e.ONE,e.ONE);break;case 3:e.blendFuncSeparate(e.ZERO,e.ONE_MINUS_SRC_COLOR,e.ZERO,e.ONE);break;case 4:e.blendFuncSeparate(e.DST_COLOR,e.ONE_MINUS_SRC_ALPHA,e.ZERO,e.ONE);break;default:z(`WebGLState: Invalid blending: `,t)}else switch(t){case 1:e.blendFuncSeparate(e.SRC_ALPHA,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);break;case 2:e.blendFuncSeparate(e.SRC_ALPHA,e.ONE,e.ONE,e.ONE);break;case 3:z(`WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true`);break;case 4:z(`WebGLState: MultiplyBlending requires material.premultipliedAlpha = true`);break;default:z(`WebGLState: Invalid blending: `,t)}y=null,b=null,S=null,C=null,w.set(0,0,0),T=0,_=t,E=u}}else a||=n,o||=r,s||=i,(n!==v||a!==x)&&(e.blendEquationSeparate(de[n],de[a]),v=n,x=a),(r!==y||i!==b||o!==S||s!==C)&&(e.blendFuncSeparate(V[r],V[i],V[o],V[s]),y=r,b=i,S=o,C=s),(c.equals(w)===!1||l!==T)&&(e.blendColor(c.r,c.g,c.b,l),w.copy(c),T=l),_=t,E=!1}function pe(t,n){t.side===2?ae(e.CULL_FACE):B(e.CULL_FACE);let r=t.side===1;n&&(r=!r),me(r),t.blending===1&&t.transparent===!1?fe(0):fe(t.blending,t.blendEquation,t.blendSrc,t.blendDst,t.blendEquationAlpha,t.blendSrcAlpha,t.blendDstAlpha,t.blendColor,t.blendAlpha,t.premultipliedAlpha),o.setFunc(t.depthFunc),o.setTest(t.depthTest),o.setMask(t.depthWrite),a.setMask(t.colorWrite);let i=t.stencilWrite;s.setTest(i),i&&(s.setMask(t.stencilWriteMask),s.setFunc(t.stencilFunc,t.stencilRef,t.stencilFuncMask),s.setOp(t.stencilFail,t.stencilZFail,t.stencilZPass)),_e(t.polygonOffset,t.polygonOffsetFactor,t.polygonOffsetUnits),t.alphaToCoverage===!0?B(e.SAMPLE_ALPHA_TO_COVERAGE):ae(e.SAMPLE_ALPHA_TO_COVERAGE)}function me(t){D!==t&&(t?e.frontFace(e.CW):e.frontFace(e.CCW),D=t)}function he(t){t===0?ae(e.CULL_FACE):(B(e.CULL_FACE),t!==O&&(t===1?e.cullFace(e.BACK):t===2?e.cullFace(e.FRONT):e.cullFace(e.FRONT_AND_BACK))),O=t}function ge(t){t!==k&&(M&&e.lineWidth(t),k=t)}function _e(t,n,r){t?(B(e.POLYGON_OFFSET_FILL),(A!==n||ee!==r)&&(A=n,ee=r,o.getReversed()&&(n=-n,r=-r),e.polygonOffset(n,r))):ae(e.POLYGON_OFFSET_FILL)}function H(t){t?B(e.SCISSOR_TEST):ae(e.SCISSOR_TEST)}function ve(t){t===void 0&&(t=e.TEXTURE0+j-1),te!==t&&(e.activeTexture(t),te=t)}function U(t,n,r){r===void 0&&(r=te===null?e.TEXTURE0+j-1:te);let i=F[r];i===void 0&&(i={type:void 0,texture:void 0},F[r]=i),(i.type!==t||i.texture!==n)&&(te!==r&&(e.activeTexture(r),te=r),e.bindTexture(t,n||R[t]),i.type=t,i.texture=n)}function ye(){let t=F[te];t!==void 0&&t.type!==void 0&&(e.bindTexture(t.type,null),t.type=void 0,t.texture=void 0)}function be(){try{e.compressedTexImage2D(...arguments)}catch(e){z(`WebGLState:`,e)}}function W(){try{e.compressedTexImage3D(...arguments)}catch(e){z(`WebGLState:`,e)}}function xe(){try{e.texSubImage2D(...arguments)}catch(e){z(`WebGLState:`,e)}}function Se(){try{e.texSubImage3D(...arguments)}catch(e){z(`WebGLState:`,e)}}function Ce(){try{e.compressedTexSubImage2D(...arguments)}catch(e){z(`WebGLState:`,e)}}function we(){try{e.compressedTexSubImage3D(...arguments)}catch(e){z(`WebGLState:`,e)}}function Te(){try{e.texStorage2D(...arguments)}catch(e){z(`WebGLState:`,e)}}function Ee(){try{e.texStorage3D(...arguments)}catch(e){z(`WebGLState:`,e)}}function De(){try{e.texImage2D(...arguments)}catch(e){z(`WebGLState:`,e)}}function Oe(){try{e.texImage3D(...arguments)}catch(e){z(`WebGLState:`,e)}}function ke(t){return d[t]===void 0?e.getParameter(t):d[t]}function Ae(t,n){d[t]!==n&&(e.pixelStorei(t,n),d[t]=n)}function je(t){re.equals(t)===!1&&(e.scissor(t.x,t.y,t.z,t.w),re.copy(t))}function Me(t){ie.equals(t)===!1&&(e.viewport(t.x,t.y,t.z,t.w),ie.copy(t))}function Ne(t,n){let r=l.get(n);r===void 0&&(r=new WeakMap,l.set(n,r));let i=r.get(t);i===void 0&&(i=e.getUniformBlockIndex(n,t.name),e.uniformBlockBinding(n,i,i),r.set(t,i))}function G(t,n,r){let i=l.get(n).get(t);c[i]!==r&&(e.bindBufferBase(e.UNIFORM_BUFFER,i,r),c[i]=r)}function Pe(){e.disable(e.BLEND),e.disable(e.CULL_FACE),e.disable(e.DEPTH_TEST),e.disable(e.POLYGON_OFFSET_FILL),e.disable(e.SCISSOR_TEST),e.disable(e.STENCIL_TEST),e.disable(e.SAMPLE_ALPHA_TO_COVERAGE),e.blendEquation(e.FUNC_ADD),e.blendFunc(e.ONE,e.ZERO),e.blendFuncSeparate(e.ONE,e.ZERO,e.ONE,e.ZERO),e.blendColor(0,0,0,0),e.colorMask(!0,!0,!0,!0),e.clearColor(0,0,0,0),e.depthMask(!0),e.depthFunc(e.LESS),o.setReversed(!1),e.clearDepth(1),e.stencilMask(4294967295),e.stencilFunc(e.ALWAYS,0,4294967295),e.stencilOp(e.KEEP,e.KEEP,e.KEEP),e.clearStencil(0),e.cullFace(e.BACK),e.frontFace(e.CCW),e.polygonOffset(0,0),e.activeTexture(e.TEXTURE0),e.bindFramebuffer(e.FRAMEBUFFER,null),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),e.bindFramebuffer(e.READ_FRAMEBUFFER,null),e.useProgram(null),e.lineWidth(1),e.scissor(0,0,e.canvas.width,e.canvas.height),e.viewport(0,0,e.canvas.width,e.canvas.height),e.pixelStorei(e.PACK_ALIGNMENT,4),e.pixelStorei(e.UNPACK_ALIGNMENT,4),e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!1),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.BROWSER_DEFAULT_WEBGL),e.pixelStorei(e.PACK_ROW_LENGTH,0),e.pixelStorei(e.PACK_SKIP_PIXELS,0),e.pixelStorei(e.PACK_SKIP_ROWS,0),e.pixelStorei(e.UNPACK_ROW_LENGTH,0),e.pixelStorei(e.UNPACK_IMAGE_HEIGHT,0),e.pixelStorei(e.UNPACK_SKIP_PIXELS,0),e.pixelStorei(e.UNPACK_SKIP_ROWS,0),e.pixelStorei(e.UNPACK_SKIP_IMAGES,0),u={},d={},te=null,F={},f={},c={},p=new WeakMap,m=[],h=null,g=!1,_=null,v=null,y=null,b=null,x=null,S=null,C=null,w=new J(0,0,0),T=0,E=!1,D=null,O=null,k=null,A=null,ee=null,re.set(0,0,e.canvas.width,e.canvas.height),ie.set(0,0,e.canvas.width,e.canvas.height),a.reset(),o.reset(),s.reset()}return{buffers:{color:a,depth:o,stencil:s},enable:B,disable:ae,bindFramebuffer:se,getBoundFramebuffer:ce,drawBuffers:le,useProgram:ue,setBlending:fe,setMaterial:pe,setFlipSided:me,setCullFace:he,setLineWidth:ge,setPolygonOffset:_e,setScissorTest:H,activeTexture:ve,bindTexture:U,unbindTexture:ye,compressedTexImage2D:be,compressedTexImage3D:W,texImage2D:De,texImage3D:Oe,pixelStorei:Ae,getParameter:ke,updateUBOMapping:Ne,uniformBlockBinding:G,texStorage2D:Te,texStorage3D:Ee,texSubImage2D:xe,texSubImage3D:Se,compressedTexSubImage2D:Ce,compressedTexSubImage3D:we,scissor:je,viewport:Me,reset:Pe}}function Pl(s,c,l,u,d,f,p){let m=c.has(`WEBGL_multisampled_render_to_texture`)?c.get(`WEBGL_multisampled_render_to_texture`):null,h=typeof navigator>`u`?!1:/OculusBrowser/g.test(navigator.userAgent),g=new H,v=new WeakMap,y=new Set,b,x=new WeakMap,S=new Set,C=new FinalizationRegistry(e=>S.delete(e)),w=!1;try{w=typeof OffscreenCanvas<`u`&&new OffscreenCanvas(1,1).getContext(`2d`)!==null}catch{}function T(e,t){return w?new OffscreenCanvas(e,t):I(`canvas`)}function E(e,t,n){let r=1,i=Ie(e);if((i.width>n||i.height>n)&&(r=n/Math.max(i.width,i.height)),r<1){if(typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<`u`&&e instanceof HTMLCanvasElement||typeof ImageBitmap<`u`&&e instanceof ImageBitmap||typeof VideoFrame<`u`&&e instanceof VideoFrame){let n=Math.floor(r*i.width),a=Math.floor(r*i.height);b===void 0&&(b=T(n,a));let o=t?T(n,a):b;return o.width=n,o.height=a,o.getContext(`2d`).drawImage(e,0,0,n,a),R(`WebGLRenderer: Texture has been resized from (`+i.width+`x`+i.height+`) to (`+n+`x`+a+`).`),o}return`data`in e&&R(`WebGLRenderer: Image in DataTexture is too big (`+i.width+`x`+i.height+`).`),e}return e}function D(e){return e.type===1015&&(c.has(`OES_texture_float_linear`)===!1||c.has(`EXT_color_buffer_float`)===!1)?!1:e.generateMipmaps}function O(e){s.generateMipmap(e)}function k(e){return e.isWebGLCubeRenderTarget?s.TEXTURE_CUBE_MAP:e.isWebGL3DRenderTarget?s.TEXTURE_3D:e.isWebGLArrayRenderTarget||e.isCompressedArrayTexture?s.TEXTURE_2D_ARRAY:s.TEXTURE_2D}function A(e,t,n,r,i,a=!1){if(e!==null){if(s[e]!==void 0)return s[e];R(`WebGLRenderer: Attempt to use non-existing WebGL internal format '`+e+`'`)}let o;r&&(o=c.get(`EXT_texture_norm16`),o||R(`WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension`));let l=t;if(t===s.RED&&(n===s.FLOAT&&(l=s.R32F),n===s.HALF_FLOAT&&(l=s.R16F),n===s.UNSIGNED_BYTE&&(l=s.R8),n===s.UNSIGNED_SHORT&&o&&(l=o.R16_EXT),n===s.SHORT&&o&&(l=o.R16_SNORM_EXT)),t===s.RED_INTEGER&&(n===s.UNSIGNED_BYTE&&(l=s.R8UI),n===s.UNSIGNED_SHORT&&(l=s.R16UI),n===s.UNSIGNED_INT&&(l=s.R32UI),n===s.BYTE&&(l=s.R8I),n===s.SHORT&&(l=s.R16I),n===s.INT&&(l=s.R32I)),t===s.RG&&(n===s.FLOAT&&(l=s.RG32F),n===s.HALF_FLOAT&&(l=s.RG16F),n===s.UNSIGNED_BYTE&&(l=s.RG8),n===s.UNSIGNED_SHORT&&o&&(l=o.RG16_EXT),n===s.SHORT&&o&&(l=o.RG16_SNORM_EXT)),t===s.RG_INTEGER&&(n===s.UNSIGNED_BYTE&&(l=s.RG8UI),n===s.UNSIGNED_SHORT&&(l=s.RG16UI),n===s.UNSIGNED_INT&&(l=s.RG32UI),n===s.BYTE&&(l=s.RG8I),n===s.SHORT&&(l=s.RG16I),n===s.INT&&(l=s.RG32I)),t===s.RGB_INTEGER&&(n===s.UNSIGNED_BYTE&&(l=s.RGB8UI),n===s.UNSIGNED_SHORT&&(l=s.RGB16UI),n===s.UNSIGNED_INT&&(l=s.RGB32UI),n===s.BYTE&&(l=s.RGB8I),n===s.SHORT&&(l=s.RGB16I),n===s.INT&&(l=s.RGB32I)),t===s.RGBA_INTEGER&&(n===s.UNSIGNED_BYTE&&(l=s.RGBA8UI),n===s.UNSIGNED_SHORT&&(l=s.RGBA16UI),n===s.UNSIGNED_INT&&(l=s.RGBA32UI),n===s.BYTE&&(l=s.RGBA8I),n===s.SHORT&&(l=s.RGBA16I),n===s.INT&&(l=s.RGBA32I)),t===s.RGB&&(n===s.UNSIGNED_SHORT&&o&&(l=o.RGB16_EXT),n===s.SHORT&&o&&(l=o.RGB16_SNORM_EXT),n===s.UNSIGNED_INT_5_9_9_9_REV&&(l=s.RGB9_E5),n===s.UNSIGNED_INT_10F_11F_11F_REV&&(l=s.R11F_G11F_B10F)),t===s.RGBA){let e=a?j:Te.getTransfer(i);n===s.FLOAT&&(l=s.RGBA32F),n===s.HALF_FLOAT&&(l=s.RGBA16F),n===s.UNSIGNED_BYTE&&(l=e===`srgb`?s.SRGB8_ALPHA8:s.RGBA8),n===s.UNSIGNED_SHORT&&o&&(l=o.RGBA16_EXT),n===s.SHORT&&o&&(l=o.RGBA16_SNORM_EXT),n===s.UNSIGNED_SHORT_4_4_4_4&&(l=s.RGBA4),n===s.UNSIGNED_SHORT_5_5_5_1&&(l=s.RGB5_A1)}return(l===s.R16F||l===s.R32F||l===s.RG16F||l===s.RG32F||l===s.RGBA16F||l===s.RGBA32F)&&c.get(`EXT_color_buffer_float`),l}function ee(e,t){let n;return e?t===null||t===1014||t===1020?n=s.DEPTH24_STENCIL8:t===1015?n=s.DEPTH32F_STENCIL8:t===1012&&(n=s.DEPTH24_STENCIL8,R(`DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.`)):t===null||t===1014||t===1020?n=s.DEPTH_COMPONENT24:t===1015?n=s.DEPTH_COMPONENT32F:t===1012&&(n=s.DEPTH_COMPONENT16),n}function M(e,t){return D(e)===!0||e.isFramebufferTexture&&e.minFilter!==1003&&e.minFilter!==1006?Math.log2(Math.max(t.width,t.height))+1:e.mipmaps.length>0?e.mipmaps.length:e.isCompressedTexture&&Array.isArray(e.image)?t.mipmaps.length:1}function N(e){let t=new WeakRef(e);u.get(e).__ref=t,S.add(t),C.register(e,t,t)}function P(e){let t=u.get(e).__ref;t!==void 0&&(S.delete(t),C.unregister(t))}function te(e){ne(e.target)}function F(e){re(e.target)}function ne(e){e.removeEventListener(`dispose`,te),P(e),L(e),e.isVideoTexture&&v.delete(e),e.isHTMLTexture&&y.delete(e)}function re(e){e.removeEventListener(`dispose`,F),P(e),oe(e)}function ie(){for(let e of S){let t=e.deref();t!==void 0&&(t.isRenderTarget===!0?re(t):ne(t))}S.clear(),y.clear()}function L(e){let t=u.get(e);if(t.__webglInit===void 0)return;let n=e.source,r=x.get(n);if(r){let i=r[t.__cacheKey];i.usedTimes--,i.usedTimes===0&&ae(e),Object.keys(r).length===0&&x.delete(n)}u.remove(e)}function ae(e){let t=u.get(e);s.deleteTexture(t.__webglTexture);let n=e.source,r=x.get(n);delete r[t.__cacheKey],p.memory.textures--}function oe(e){let t=u.get(e);t.__depthDisposeCallback&&t.__depthDisposeCallback();let n=e.depthTexture;if(n&&n.renderTarget===e&&ne(n),e.isWebGLCubeRenderTarget)for(let e=0;e<6;e++){if(Array.isArray(t.__webglFramebuffer[e]))for(let n=0;n<t.__webglFramebuffer[e].length;n++)s.deleteFramebuffer(t.__webglFramebuffer[e][n]);else s.deleteFramebuffer(t.__webglFramebuffer[e]);t.__webglDepthbuffer&&s.deleteRenderbuffer(t.__webglDepthbuffer[e])}else{if(Array.isArray(t.__webglFramebuffer))for(let e=0;e<t.__webglFramebuffer.length;e++)s.deleteFramebuffer(t.__webglFramebuffer[e]);else s.deleteFramebuffer(t.__webglFramebuffer);if(t.__webglDepthbuffer&&s.deleteRenderbuffer(t.__webglDepthbuffer),t.__webglMultisampledFramebuffer&&s.deleteFramebuffer(t.__webglMultisampledFramebuffer),t.__webglColorRenderbuffer)for(let e=0;e<t.__webglColorRenderbuffer.length;e++)t.__webglColorRenderbuffer[e]&&s.deleteRenderbuffer(t.__webglColorRenderbuffer[e]);t.__webglDepthRenderbuffer&&s.deleteRenderbuffer(t.__webglDepthRenderbuffer)}let r=e.textures;for(let e=0,t=r.length;e<t;e++){let t=u.get(r[e]);t.__webglTexture&&(s.deleteTexture(t.__webglTexture),p.memory.textures--),u.remove(r[e])}u.remove(e)}let se=0;function ce(){se=0}function le(){return se}function ue(e){se=e}function de(){let e=se;return e>=d.maxTextures&&R(`WebGLTextures: Trying to use `+(e+1)+` texture units while this GPU supports only `+d.maxTextures),se+=1,e}function V(e){let t=[];return t.push(e.wrapS),t.push(e.wrapT),t.push(e.wrapR||0),t.push(e.magFilter),t.push(e.minFilter),t.push(e.anisotropy),t.push(e.internalFormat),t.push(e.format),t.push(e.type),t.push(e.generateMipmaps),t.push(e.mipmapsAutoUpdate),t.push(e.premultiplyAlpha),t.push(e.flipY),t.push(e.unpackAlignment),t.push(e.colorSpace),t.join()}function fe(e,t){let n=u.get(e);if(e.isVideoTexture&&Pe(e),e.isRenderTargetTexture===!1&&e.isExternalTexture!==!0&&e.version>0&&n.__version!==e.version){let r=e.image;if(r===null)R(`WebGLRenderer: Texture marked for update but no image data found.`);else if(r.complete===!1)R(`WebGLRenderer: Texture marked for update but image is incomplete`);else{xe(n,e,t);return}}else e.isExternalTexture&&(n.__webglTexture=e.sourceTexture?e.sourceTexture:null);l.bindTexture(s.TEXTURE_2D,n.__webglTexture,s.TEXTURE0+t)}function pe(e,t){let n=u.get(e);e.isRenderTargetTexture===!1&&e.version>0&&n.__version!==e.version?xe(n,e,t):(e.isExternalTexture&&(n.__webglTexture=e.sourceTexture?e.sourceTexture:null),l.bindTexture(s.TEXTURE_2D_ARRAY,n.__webglTexture,s.TEXTURE0+t))}function me(e,t){let n=u.get(e);e.isRenderTargetTexture===!1&&e.version>0&&n.__version!==e.version?xe(n,e,t):l.bindTexture(s.TEXTURE_3D,n.__webglTexture,s.TEXTURE0+t)}function he(e,t){let n=u.get(e);e.version>0&&n.__version!==e.version?Se(n,e,t):l.bindTexture(s.TEXTURE_CUBE_MAP,n.__webglTexture,s.TEXTURE0+t)}let ge={[e]:s.REPEAT,[t]:s.CLAMP_TO_EDGE,[n]:s.MIRRORED_REPEAT},_e={[r]:s.NEAREST,[i]:s.NEAREST_MIPMAP_NEAREST,1005:s.NEAREST_MIPMAP_LINEAR,[a]:s.LINEAR,1007:s.LINEAR_MIPMAP_NEAREST,[o]:s.LINEAR_MIPMAP_LINEAR},ve={512:s.NEVER,519:s.ALWAYS,513:s.LESS,515:s.LEQUAL,514:s.EQUAL,518:s.GEQUAL,516:s.GREATER,517:s.NOTEQUAL};function U(e,t){let n=t.magFilter,a=t.minFilter;if(t.type===1015&&t.format!==1026&&t.format!==1027&&c.has(`OES_texture_float_linear`)===!1&&((n!==1003||a!==1003&&a!==1004)&&B(`WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device. Falling back to nearest filtering.`),n=r,a=a!==1003&&a!==1006&&t.mipmaps.length>0?i:r),s.texParameteri(e,s.TEXTURE_WRAP_S,ge[t.wrapS]),s.texParameteri(e,s.TEXTURE_WRAP_T,ge[t.wrapT]),(e===s.TEXTURE_3D||e===s.TEXTURE_2D_ARRAY)&&s.texParameteri(e,s.TEXTURE_WRAP_R,ge[t.wrapR]),s.texParameteri(e,s.TEXTURE_MAG_FILTER,_e[n]),s.texParameteri(e,s.TEXTURE_MIN_FILTER,_e[a]),t.compareFunction&&(s.texParameteri(e,s.TEXTURE_COMPARE_MODE,s.COMPARE_REF_TO_TEXTURE),s.texParameteri(e,s.TEXTURE_COMPARE_FUNC,ve[t.compareFunction])),c.has(`EXT_texture_filter_anisotropic`)===!0){if(t.magFilter===1003||t.minFilter!==1005&&t.minFilter!==1008||t.type===1015&&c.has(`OES_texture_float_linear`)===!1)return;if(t.anisotropy>1||u.get(t).__currentAnisotropy){let n=c.get(`EXT_texture_filter_anisotropic`);s.texParameterf(e,n.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(t.anisotropy,d.getMaxAnisotropy())),u.get(t).__currentAnisotropy=t.anisotropy}}}function ye(e,t){let n=!1;e.__webglInit===void 0&&(e.__webglInit=!0,t.addEventListener(`dispose`,te),N(t));let r=t.source,i=x.get(r);i===void 0&&(i={},x.set(r,i));let a=V(t);if(a!==e.__cacheKey){i[a]===void 0&&(i[a]={texture:s.createTexture(),usedTimes:0},p.memory.textures++,n=!0),i[a].usedTimes++;let r=i[e.__cacheKey];r!==void 0&&(i[e.__cacheKey].usedTimes--,r.usedTimes===0&&ae(t)),e.__cacheKey=a,e.__webglTexture=i[a].texture}return n}function be(e,t,n){return Math.floor(Math.floor(e/n)/t)}function W(e,t,n,r){let i=e.updateRanges;if(i.length===0)l.texSubImage2D(s.TEXTURE_2D,0,0,0,t.width,t.height,n,r,t.data);else{i.sort((e,t)=>e.start-t.start);let a=0;for(let e=1;e<i.length;e++){let n=i[a],r=i[e],o=n.start+n.count,s=be(r.start,t.width,4),c=be(n.start,t.width,4);r.start<=o+1&&s===c&&be(r.start+r.count-1,t.width,4)===s?n.count=Math.max(n.count,r.start+r.count-n.start):(++a,i[a]=r)}i.length=a+1;let o=l.getParameter(s.UNPACK_ROW_LENGTH),c=l.getParameter(s.UNPACK_SKIP_PIXELS),u=l.getParameter(s.UNPACK_SKIP_ROWS);l.pixelStorei(s.UNPACK_ROW_LENGTH,t.width);for(let e=0,a=i.length;e<a;e++){let a=i[e],o=Math.floor(a.start/4),c=Math.ceil(a.count/4),u=o%t.width,d=Math.floor(o/t.width),f=c;l.pixelStorei(s.UNPACK_SKIP_PIXELS,u),l.pixelStorei(s.UNPACK_SKIP_ROWS,d),l.texSubImage2D(s.TEXTURE_2D,0,u,d,f,1,n,r,t.data)}e.clearUpdateRanges(),l.pixelStorei(s.UNPACK_ROW_LENGTH,o),l.pixelStorei(s.UNPACK_SKIP_PIXELS,c),l.pixelStorei(s.UNPACK_SKIP_ROWS,u)}}function xe(e,t,n){let r=s.TEXTURE_2D;(t.isDataArrayTexture||t.isCompressedArrayTexture)&&(r=s.TEXTURE_2D_ARRAY),t.isData3DTexture&&(r=s.TEXTURE_3D);let i=ye(e,t),a=t.source;l.bindTexture(r,e.__webglTexture,s.TEXTURE0+n);let o=u.get(a);if(a.version!==o.__version||i===!0){if(l.activeTexture(s.TEXTURE0+n),!(typeof ImageBitmap<`u`&&t.image instanceof ImageBitmap)){let e=Te.getPrimaries(Te.workingColorSpace),n=t.colorSpace===``?null:Te.getPrimaries(t.colorSpace),r=t.colorSpace===``||e===n?s.NONE:s.BROWSER_DEFAULT_WEBGL;l.pixelStorei(s.UNPACK_FLIP_Y_WEBGL,t.flipY),l.pixelStorei(s.UNPACK_PREMULTIPLY_ALPHA_WEBGL,t.premultiplyAlpha),l.pixelStorei(s.UNPACK_COLORSPACE_CONVERSION_WEBGL,r)}l.pixelStorei(s.UNPACK_ALIGNMENT,t.unpackAlignment);let c=E(t.image,!1,d.maxTextureSize);c=Fe(t,c);let u=f.convert(t.format,t.colorSpace),p=f.convert(t.type),m=A(t.internalFormat,u,p,t.normalized,t.colorSpace,t.isVideoTexture);U(r,t);let h,g=t.mipmaps,v=t.isVideoTexture!==!0,b=o.__version===void 0||i===!0,x=a.dataReady,S=M(t,c);if(t.isDepthTexture)m=ee(t.format===_,t.type),b&&(v?l.texStorage2D(s.TEXTURE_2D,1,m,c.width,c.height):l.texImage2D(s.TEXTURE_2D,0,m,c.width,c.height,0,u,p,null));else if(t.isDataTexture){if(g.length>0){v&&b&&l.texStorage2D(s.TEXTURE_2D,S,m,g[0].width,g[0].height);for(let e=0,t=g.length;e<t;e++)h=g[e],v?x&&l.texSubImage2D(s.TEXTURE_2D,e,0,0,h.width,h.height,u,p,h.data):l.texImage2D(s.TEXTURE_2D,e,m,h.width,h.height,0,u,p,h.data);t.generateMipmaps=!1}else v?(b&&l.texStorage2D(s.TEXTURE_2D,S,m,c.width,c.height),x&&W(t,c,u,p)):l.texImage2D(s.TEXTURE_2D,0,m,c.width,c.height,0,u,p,c.data)}else if(t.isCompressedTexture){if(t.isCompressedArrayTexture){v&&b&&l.texStorage3D(s.TEXTURE_2D_ARRAY,S,m,g[0].width,g[0].height,c.depth);for(let e=0,n=g.length;e<n;e++)if(h=g[e],t.format!==1023){if(u!==null){if(v){if(x){if(t.layerUpdates.size>0){let n=ko(h.width,h.height,t.format,t.type);for(let r of t.layerUpdates){let t=h.data.subarray(r*n/h.data.BYTES_PER_ELEMENT,(r+1)*n/h.data.BYTES_PER_ELEMENT);l.compressedTexSubImage3D(s.TEXTURE_2D_ARRAY,e,0,0,r,h.width,h.height,1,u,t)}}else l.compressedTexSubImage3D(s.TEXTURE_2D_ARRAY,e,0,0,0,h.width,h.height,c.depth,u,h.data)}}else l.compressedTexImage3D(s.TEXTURE_2D_ARRAY,e,m,h.width,h.height,c.depth,0,h.data,0,0)}else R(`WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()`)}else v?x&&l.texSubImage3D(s.TEXTURE_2D_ARRAY,e,0,0,0,h.width,h.height,c.depth,u,p,h.data):l.texImage3D(s.TEXTURE_2D_ARRAY,e,m,h.width,h.height,c.depth,0,u,p,h.data);t.layerUpdates.size>0&&t.clearLayerUpdates()}else{v&&b&&l.texStorage2D(s.TEXTURE_2D,S,m,g[0].width,g[0].height);for(let e=0,n=g.length;e<n;e++)h=g[e],t.format===1023?v?x&&l.texSubImage2D(s.TEXTURE_2D,e,0,0,h.width,h.height,u,p,h.data):l.texImage2D(s.TEXTURE_2D,e,m,h.width,h.height,0,u,p,h.data):u===null?R(`WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()`):v?x&&l.compressedTexSubImage2D(s.TEXTURE_2D,e,0,0,h.width,h.height,u,h.data):l.compressedTexImage2D(s.TEXTURE_2D,e,m,h.width,h.height,0,h.data)}}else if(t.isDataArrayTexture){if(v){if(b&&l.texStorage3D(s.TEXTURE_2D_ARRAY,S,m,c.width,c.height,c.depth),x){if(t.layerUpdates.size>0){let e=ko(c.width,c.height,t.format,t.type);for(let n of t.layerUpdates){let t=c.data.subarray(n*e/c.data.BYTES_PER_ELEMENT,(n+1)*e/c.data.BYTES_PER_ELEMENT);l.texSubImage3D(s.TEXTURE_2D_ARRAY,0,0,0,n,c.width,c.height,1,u,p,t)}t.clearLayerUpdates()}else l.texSubImage3D(s.TEXTURE_2D_ARRAY,0,0,0,0,c.width,c.height,c.depth,u,p,c.data)}}else l.texImage3D(s.TEXTURE_2D_ARRAY,0,m,c.width,c.height,c.depth,0,u,p,c.data)}else if(t.isData3DTexture)v?(b&&l.texStorage3D(s.TEXTURE_3D,S,m,c.width,c.height,c.depth),x&&l.texSubImage3D(s.TEXTURE_3D,0,0,0,0,c.width,c.height,c.depth,u,p,c.data)):l.texImage3D(s.TEXTURE_3D,0,m,c.width,c.height,c.depth,0,u,p,c.data);else if(t.isFramebufferTexture){if(b){if(v)l.texStorage2D(s.TEXTURE_2D,S,m,c.width,c.height);else{let e=c.width,t=c.height;for(let n=0;n<S;n++)l.texImage2D(s.TEXTURE_2D,n,m,e,t,0,u,p,null),e>>=1,t>>=1}}}else if(t.isHTMLTexture){if(typeof s.texElementSubImage2D==`function`){let n=s.canvas;if(n.getAttribute(`content`)!==`drawable`&&n.setAttribute(`content`,`drawable`),c.hasAttribute(`drawable`)||c.setAttribute(`drawable`,``),c.parentNode!==n){n.appendChild(c),y.add(t),n.onpaint=e=>{let t=e.changedElements;for(let e of y)t.includes(e.image)&&(e.needsUpdate=!0)},n.requestPaint();return}let r;try{r=n.getElementImageDefaultSize(c)}catch(e){if(e.name!==`InvalidStateError`)throw e;n.requestPaint();return}let i=Math.ceil(r.width),a=Math.ceil(r.height);if(i===0||a===0)return;(b||e.__width!==i||e.__height!==a)&&(l.texImage2D(s.TEXTURE_2D,0,s.RGBA8,i,a,0,s.RGBA,s.UNSIGNED_BYTE,null),e.__width=i,e.__height=a),s.texElementSubImage2D(s.TEXTURE_2D,0,0,0,c,{width:i,height:a}),s.texParameteri(s.TEXTURE_2D,s.TEXTURE_MIN_FILTER,s.LINEAR),s.texParameteri(s.TEXTURE_2D,s.TEXTURE_WRAP_S,s.CLAMP_TO_EDGE),s.texParameteri(s.TEXTURE_2D,s.TEXTURE_WRAP_T,s.CLAMP_TO_EDGE)}}else if(g.length>0){if(v&&b){let e=Ie(g[0]);l.texStorage2D(s.TEXTURE_2D,S,m,e.width,e.height)}for(let e=0,t=g.length;e<t;e++)h=g[e],v?x&&l.texSubImage2D(s.TEXTURE_2D,e,0,0,u,p,h):l.texImage2D(s.TEXTURE_2D,e,m,u,p,h);t.generateMipmaps=!1}else if(v){if(b){let e=Ie(c);l.texStorage2D(s.TEXTURE_2D,S,m,e.width,e.height)}x&&l.texSubImage2D(s.TEXTURE_2D,0,0,0,u,p,c)}else l.texImage2D(s.TEXTURE_2D,0,m,u,p,c);D(t)&&t.mipmapsAutoUpdate===!0&&O(r),o.__version=a.version,t.onUpdate&&t.onUpdate(t)}e.__version=t.version}function Se(e,t,n){if(t.image.length!==6)return;let r=ye(e,t),i=t.source;l.bindTexture(s.TEXTURE_CUBE_MAP,e.__webglTexture,s.TEXTURE0+n);let a=u.get(i);if(i.version!==a.__version||r===!0){l.activeTexture(s.TEXTURE0+n);let e=Te.getPrimaries(Te.workingColorSpace),o=t.colorSpace===``?null:Te.getPrimaries(t.colorSpace),c=t.colorSpace===``||e===o?s.NONE:s.BROWSER_DEFAULT_WEBGL;l.pixelStorei(s.UNPACK_FLIP_Y_WEBGL,t.flipY),l.pixelStorei(s.UNPACK_PREMULTIPLY_ALPHA_WEBGL,t.premultiplyAlpha),l.pixelStorei(s.UNPACK_ALIGNMENT,t.unpackAlignment),l.pixelStorei(s.UNPACK_COLORSPACE_CONVERSION_WEBGL,c);let u=t.isCompressedTexture||t.image[0].isCompressedTexture,p=t.image[0]&&t.image[0].isDataTexture,m=[];for(let e=0;e<6;e++)!u&&!p?m[e]=E(t.image[e],!0,d.maxCubemapSize):m[e]=p?t.image[e].image:t.image[e],m[e]=Fe(t,m[e]);let h=m[0],g=f.convert(t.format,t.colorSpace),v=f.convert(t.type),y=A(t.internalFormat,g,v,t.normalized,t.colorSpace),b=t.isVideoTexture!==!0,x=a.__version===void 0||r===!0,S=i.dataReady,C=M(t,h);U(s.TEXTURE_CUBE_MAP,t);let w;if(t.isDepthTexture){if(y=ee(t.format===_,t.type),x){if(b)l.texStorage2D(s.TEXTURE_CUBE_MAP,1,y,h.width,h.height);else for(let e=0;e<6;e++)l.texImage2D(s.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,y,h.width,h.height,0,g,v,null)}}else if(u){b&&x&&l.texStorage2D(s.TEXTURE_CUBE_MAP,C,y,h.width,h.height);for(let e=0;e<6;e++){w=m[e].mipmaps;for(let n=0;n<w.length;n++){let r=w[n];t.format===1023?b?S&&l.texSubImage2D(s.TEXTURE_CUBE_MAP_POSITIVE_X+e,n,0,0,r.width,r.height,g,v,r.data):l.texImage2D(s.TEXTURE_CUBE_MAP_POSITIVE_X+e,n,y,r.width,r.height,0,g,v,r.data):g===null?R(`WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()`):b?S&&l.compressedTexSubImage2D(s.TEXTURE_CUBE_MAP_POSITIVE_X+e,n,0,0,r.width,r.height,g,r.data):l.compressedTexImage2D(s.TEXTURE_CUBE_MAP_POSITIVE_X+e,n,y,r.width,r.height,0,r.data)}}}else{if(w=t.mipmaps,b&&x){w.length>0&&C++;let e=Ie(m[0]);l.texStorage2D(s.TEXTURE_CUBE_MAP,C,y,e.width,e.height)}for(let e=0;e<6;e++)if(p){b?S&&l.texSubImage2D(s.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,0,0,m[e].width,m[e].height,g,v,m[e].data):l.texImage2D(s.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,y,m[e].width,m[e].height,0,g,v,m[e].data);for(let t=0;t<w.length;t++){let n=w[t].image[e].image;b?S&&l.texSubImage2D(s.TEXTURE_CUBE_MAP_POSITIVE_X+e,t+1,0,0,n.width,n.height,g,v,n.data):l.texImage2D(s.TEXTURE_CUBE_MAP_POSITIVE_X+e,t+1,y,n.width,n.height,0,g,v,n.data)}}else{b?S&&l.texSubImage2D(s.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,0,0,g,v,m[e]):l.texImage2D(s.TEXTURE_CUBE_MAP_POSITIVE_X+e,0,y,g,v,m[e]);for(let t=0;t<w.length;t++){let n=w[t];b?S&&l.texSubImage2D(s.TEXTURE_CUBE_MAP_POSITIVE_X+e,t+1,0,0,g,v,n.image[e]):l.texImage2D(s.TEXTURE_CUBE_MAP_POSITIVE_X+e,t+1,y,g,v,n.image[e])}}}D(t)&&t.mipmapsAutoUpdate===!0&&O(s.TEXTURE_CUBE_MAP),a.__version=i.version,t.onUpdate&&t.onUpdate(t)}e.__version=t.version}function Ce(e,t,n,r,i,a){let o=f.convert(n.format,n.colorSpace),c=f.convert(n.type),d=A(n.internalFormat,o,c,n.normalized,n.colorSpace),p=u.get(t),h=u.get(n);if(h.__renderTarget=t,!p.__hasExternalTextures){let e=Math.max(1,t.width>>a),n=Math.max(1,t.height>>a);i===s.TEXTURE_3D||i===s.TEXTURE_2D_ARRAY?l.texImage3D(i,a,d,e,n,t.depth,0,o,c,null):l.texImage2D(i,a,d,e,n,0,o,c,null)}l.bindFramebuffer(s.FRAMEBUFFER,e),G(t)?m.framebufferTexture2DMultisampleEXT(s.FRAMEBUFFER,r,i,h.__webglTexture,0,Ne(t)):(i===s.TEXTURE_2D||i>=s.TEXTURE_CUBE_MAP_POSITIVE_X&&i<=s.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&s.framebufferTexture2D(s.FRAMEBUFFER,r,i,h.__webglTexture,a),l.bindFramebuffer(s.FRAMEBUFFER,null)}function we(e,t,n){if(s.bindRenderbuffer(s.RENDERBUFFER,e),t.depthBuffer){let r=t.depthTexture,i=r&&r.isDepthTexture?r.type:null,a=ee(t.stencilBuffer,i),o=t.stencilBuffer?s.DEPTH_STENCIL_ATTACHMENT:s.DEPTH_ATTACHMENT;G(t)?m.renderbufferStorageMultisampleEXT(s.RENDERBUFFER,Ne(t),a,t.width,t.height):n?s.renderbufferStorageMultisample(s.RENDERBUFFER,Ne(t),a,t.width,t.height):s.renderbufferStorage(s.RENDERBUFFER,a,t.width,t.height),s.framebufferRenderbuffer(s.FRAMEBUFFER,o,s.RENDERBUFFER,e)}else{let e=t.textures;for(let r=0;r<e.length;r++){let i=e[r],a=f.convert(i.format,i.colorSpace),o=f.convert(i.type),c=A(i.internalFormat,a,o,i.normalized,i.colorSpace);G(t)?m.renderbufferStorageMultisampleEXT(s.RENDERBUFFER,Ne(t),c,t.width,t.height):n?s.renderbufferStorageMultisample(s.RENDERBUFFER,Ne(t),c,t.width,t.height):s.renderbufferStorage(s.RENDERBUFFER,c,t.width,t.height)}}s.bindRenderbuffer(s.RENDERBUFFER,null)}function Ee(e,t,n){let r=t.isWebGLCubeRenderTarget===!0;if(l.bindFramebuffer(s.FRAMEBUFFER,e),!(t.depthTexture&&t.depthTexture.isDepthTexture))throw Error(`THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.`);let i=u.get(t.depthTexture);i.__renderTarget=t;let a=r?t.depthTexture.image[0]:t.depthTexture.image;i.__webglTexture&&a.width===t.width&&a.height===t.height||(a.width=t.width,a.height=t.height,t.depthTexture.needsUpdate=!0),r?he(t.depthTexture,0):fe(t.depthTexture,0);let o=i.__webglTexture,c=Ne(t),d=r?s.TEXTURE_CUBE_MAP_POSITIVE_X+n:s.TEXTURE_2D,f=t.depthTexture.format===1027?s.DEPTH_STENCIL_ATTACHMENT:s.DEPTH_ATTACHMENT;if(t.depthTexture.format===1026)G(t)?m.framebufferTexture2DMultisampleEXT(s.FRAMEBUFFER,f,d,o,0,c):s.framebufferTexture2D(s.FRAMEBUFFER,f,d,o,0);else if(t.depthTexture.format===1027)G(t)?m.framebufferTexture2DMultisampleEXT(s.FRAMEBUFFER,f,d,o,0,c):s.framebufferTexture2D(s.FRAMEBUFFER,f,d,o,0);else throw Error(`THREE.WebGLTextures: Unknown depthTexture format.`)}function De(e){let t=u.get(e),n=e.isWebGLCubeRenderTarget===!0;if(t.__boundDepthTexture!==e.depthTexture){let n=e.depthTexture;if(t.__depthDisposeCallback&&t.__depthDisposeCallback(),n){let e=()=>{delete t.__boundDepthTexture,delete t.__depthDisposeCallback,n.removeEventListener(`dispose`,e)};n.addEventListener(`dispose`,e),t.__depthDisposeCallback=e}t.__boundDepthTexture=n}if(e.depthTexture&&!t.__autoAllocateDepthBuffer){if(n)for(let n=0;n<6;n++)Ee(t.__webglFramebuffer[n],e,n);else e.texture.mipmaps.length>0?Ee(t.__webglFramebuffer[0],e,0):Ee(t.__webglFramebuffer,e,0)}else if(n){t.__webglDepthbuffer=[];for(let n=0;n<6;n++)if(l.bindFramebuffer(s.FRAMEBUFFER,t.__webglFramebuffer[n]),t.__webglDepthbuffer[n]===void 0)t.__webglDepthbuffer[n]=s.createRenderbuffer(),we(t.__webglDepthbuffer[n],e,!1);else{let r=e.stencilBuffer?s.DEPTH_STENCIL_ATTACHMENT:s.DEPTH_ATTACHMENT,i=t.__webglDepthbuffer[n];s.bindRenderbuffer(s.RENDERBUFFER,i),s.framebufferRenderbuffer(s.FRAMEBUFFER,r,s.RENDERBUFFER,i)}}else if(e.texture.mipmaps.length>0?l.bindFramebuffer(s.FRAMEBUFFER,t.__webglFramebuffer[0]):l.bindFramebuffer(s.FRAMEBUFFER,t.__webglFramebuffer),t.__webglDepthbuffer===void 0)t.__webglDepthbuffer=s.createRenderbuffer(),we(t.__webglDepthbuffer,e,!1);else{let n=e.stencilBuffer?s.DEPTH_STENCIL_ATTACHMENT:s.DEPTH_ATTACHMENT,r=t.__webglDepthbuffer;s.bindRenderbuffer(s.RENDERBUFFER,r),s.framebufferRenderbuffer(s.FRAMEBUFFER,n,s.RENDERBUFFER,r)}l.bindFramebuffer(s.FRAMEBUFFER,null)}function Oe(e,t,n){let r=u.get(e);t!==void 0&&Ce(r.__webglFramebuffer,e,e.texture,s.COLOR_ATTACHMENT0,s.TEXTURE_2D,0),n!==void 0&&De(e)}function ke(e){let t=e.texture,n=u.get(e),r=u.get(t);e.addEventListener(`dispose`,F),N(e);let i=e.textures,a=e.isWebGLCubeRenderTarget===!0,o=i.length>1;if(o||(r.__webglTexture===void 0&&(r.__webglTexture=s.createTexture()),r.__version=t.version,p.memory.textures++),a){n.__webglFramebuffer=[];for(let e=0;e<6;e++)if(t.mipmaps.length>0){n.__webglFramebuffer[e]=[];for(let r=0;r<t.mipmaps.length;r++)n.__webglFramebuffer[e][r]=s.createFramebuffer()}else n.__webglFramebuffer[e]=s.createFramebuffer()}else{if(t.mipmaps.length>0){n.__webglFramebuffer=[];for(let e=0;e<t.mipmaps.length;e++)n.__webglFramebuffer[e]=s.createFramebuffer()}else n.__webglFramebuffer=s.createFramebuffer();if(o)for(let e=0,t=i.length;e<t;e++){let t=u.get(i[e]);t.__webglTexture===void 0&&(t.__webglTexture=s.createTexture(),p.memory.textures++)}if(e.samples>0&&G(e)===!1){n.__webglMultisampledFramebuffer=s.createFramebuffer(),n.__webglColorRenderbuffer=[],l.bindFramebuffer(s.FRAMEBUFFER,n.__webglMultisampledFramebuffer);for(let t=0;t<i.length;t++){let r=i[t];n.__webglColorRenderbuffer[t]=s.createRenderbuffer(),s.bindRenderbuffer(s.RENDERBUFFER,n.__webglColorRenderbuffer[t]);let a=f.convert(r.format,r.colorSpace),o=f.convert(r.type),c=A(r.internalFormat,a,o,r.normalized,r.colorSpace,e.isXRRenderTarget===!0),l=Ne(e);s.renderbufferStorageMultisample(s.RENDERBUFFER,l,c,e.width,e.height),s.framebufferRenderbuffer(s.FRAMEBUFFER,s.COLOR_ATTACHMENT0+t,s.RENDERBUFFER,n.__webglColorRenderbuffer[t])}s.bindRenderbuffer(s.RENDERBUFFER,null),e.depthBuffer&&(n.__webglDepthRenderbuffer=s.createRenderbuffer(),we(n.__webglDepthRenderbuffer,e,!0)),l.bindFramebuffer(s.FRAMEBUFFER,null)}}if(a){l.bindTexture(s.TEXTURE_CUBE_MAP,r.__webglTexture),U(s.TEXTURE_CUBE_MAP,t);for(let r=0;r<6;r++)if(t.mipmaps.length>0)for(let i=0;i<t.mipmaps.length;i++)Ce(n.__webglFramebuffer[r][i],e,t,s.COLOR_ATTACHMENT0,s.TEXTURE_CUBE_MAP_POSITIVE_X+r,i);else Ce(n.__webglFramebuffer[r],e,t,s.COLOR_ATTACHMENT0,s.TEXTURE_CUBE_MAP_POSITIVE_X+r,0);D(t)?O(s.TEXTURE_CUBE_MAP):t.mipmaps.length>0&&s.texParameteri(s.TEXTURE_CUBE_MAP,s.TEXTURE_MAX_LEVEL,t.mipmaps.length-1),l.unbindTexture()}else if(o){for(let t=0,r=i.length;t<r;t++){let r=i[t],a=u.get(r),o=s.TEXTURE_2D;(e.isWebGL3DRenderTarget||e.isWebGLArrayRenderTarget)&&(o=e.isWebGL3DRenderTarget?s.TEXTURE_3D:s.TEXTURE_2D_ARRAY),l.bindTexture(o,a.__webglTexture),U(o,r),Ce(n.__webglFramebuffer,e,r,s.COLOR_ATTACHMENT0+t,o,0),D(r)&&O(o)}l.unbindTexture()}else{let i=s.TEXTURE_2D;if((e.isWebGL3DRenderTarget||e.isWebGLArrayRenderTarget)&&(i=e.isWebGL3DRenderTarget?s.TEXTURE_3D:s.TEXTURE_2D_ARRAY),l.bindTexture(i,r.__webglTexture),U(i,t),t.mipmaps.length>0)for(let r=0;r<t.mipmaps.length;r++)Ce(n.__webglFramebuffer[r],e,t,s.COLOR_ATTACHMENT0,i,r);else Ce(n.__webglFramebuffer,e,t,s.COLOR_ATTACHMENT0,i,0);D(t)?O(i):t.mipmaps.length>0&&s.texParameteri(i,s.TEXTURE_MAX_LEVEL,t.mipmaps.length-1),l.unbindTexture()}e.depthBuffer&&De(e)}function Ae(e){let t=e.textures;for(let n=0,r=t.length;n<r;n++){let r=t[n];if(D(r)&&r.mipmapsAutoUpdate===!0){let t=k(e),n=u.get(r).__webglTexture;l.bindTexture(t,n),O(t),l.unbindTexture()}}}let je=[];function Me(e){if(e.samples>0){if(G(e)===!1){let t=e.textures,n=e.width,r=e.height,i=s.COLOR_BUFFER_BIT,a=e.stencilBuffer?s.DEPTH_STENCIL_ATTACHMENT:s.DEPTH_ATTACHMENT,o=u.get(e),c=t.length>1;if(c)for(let e=0;e<t.length;e++)l.bindFramebuffer(s.FRAMEBUFFER,o.__webglMultisampledFramebuffer),s.framebufferRenderbuffer(s.FRAMEBUFFER,s.COLOR_ATTACHMENT0+e,s.RENDERBUFFER,null),l.bindFramebuffer(s.FRAMEBUFFER,o.__webglFramebuffer),s.framebufferTexture2D(s.DRAW_FRAMEBUFFER,s.COLOR_ATTACHMENT0+e,s.TEXTURE_2D,null,0);l.bindFramebuffer(s.READ_FRAMEBUFFER,o.__webglMultisampledFramebuffer),e.texture.mipmaps.length>0?l.bindFramebuffer(s.DRAW_FRAMEBUFFER,o.__webglFramebuffer[0]):l.bindFramebuffer(s.DRAW_FRAMEBUFFER,o.__webglFramebuffer);for(let l=0;l<t.length;l++){if(e.resolveDepthBuffer&&(e.depthBuffer&&(i|=s.DEPTH_BUFFER_BIT),e.stencilBuffer&&e.resolveStencilBuffer&&(i|=s.STENCIL_BUFFER_BIT)),c){s.framebufferRenderbuffer(s.READ_FRAMEBUFFER,s.COLOR_ATTACHMENT0,s.RENDERBUFFER,o.__webglColorRenderbuffer[l]);let e=u.get(t[l]).__webglTexture;s.framebufferTexture2D(s.DRAW_FRAMEBUFFER,s.COLOR_ATTACHMENT0,s.TEXTURE_2D,e,0)}s.blitFramebuffer(0,0,n,r,0,0,n,r,i,s.NEAREST),h===!0&&(je.length=0,je.push(s.COLOR_ATTACHMENT0+l),e.depthBuffer&&e.storeMultisampledDepthBuffer===!1&&je.push(a),s.invalidateFramebuffer(s.READ_FRAMEBUFFER,je))}if(l.bindFramebuffer(s.READ_FRAMEBUFFER,null),l.bindFramebuffer(s.DRAW_FRAMEBUFFER,null),c)for(let e=0;e<t.length;e++){l.bindFramebuffer(s.FRAMEBUFFER,o.__webglMultisampledFramebuffer),s.framebufferRenderbuffer(s.FRAMEBUFFER,s.COLOR_ATTACHMENT0+e,s.RENDERBUFFER,o.__webglColorRenderbuffer[e]);let n=u.get(t[e]).__webglTexture;l.bindFramebuffer(s.FRAMEBUFFER,o.__webglFramebuffer),s.framebufferTexture2D(s.DRAW_FRAMEBUFFER,s.COLOR_ATTACHMENT0+e,s.TEXTURE_2D,n,0)}l.bindFramebuffer(s.DRAW_FRAMEBUFFER,o.__webglMultisampledFramebuffer)}else if(e.depthBuffer&&e.storeMultisampledDepthBuffer===!1&&h){let t=e.stencilBuffer?s.DEPTH_STENCIL_ATTACHMENT:s.DEPTH_ATTACHMENT;s.invalidateFramebuffer(s.DRAW_FRAMEBUFFER,[t])}}}function Ne(e){return Math.min(d.maxSamples,e.samples)}function G(e){let t=u.get(e);return e.samples>0&&c.has(`WEBGL_multisampled_render_to_texture`)===!0&&t.__useRenderToTexture!==!1}function Pe(e){let t=p.render.frame;v.get(e)!==t&&(v.set(e,t),e.update())}function Fe(e,t){let n=e.colorSpace,r=e.format,i=e.type;return e.isCompressedTexture===!0||e.isVideoTexture===!0||n!==`srgb-linear`&&n!==``&&(Te.getTransfer(n)===`srgb`?(r!==1023||i!==1009)&&R(`WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType.`):z(`WebGLTextures: Unsupported texture color space:`,n)),t}function Ie(e){return typeof HTMLImageElement<`u`&&e instanceof HTMLImageElement?(g.width=e.naturalWidth||e.width,g.height=e.naturalHeight||e.height):typeof VideoFrame<`u`&&e instanceof VideoFrame?(g.width=e.displayWidth,g.height=e.displayHeight):(g.width=e.width,g.height=e.height),g}this.allocateTextureUnit=de,this.resetTextureUnits=ce,this.getTextureUnits=le,this.setTextureUnits=ue,this.setTexture2D=fe,this.setTexture2DArray=pe,this.setTexture3D=me,this.setTextureCube=he,this.rebindTextures=Oe,this.setupRenderTarget=ke,this.updateRenderTargetMipmap=Ae,this.updateMultisampleRenderTarget=Me,this.setupDepthRenderbuffer=De,this.setupFrameBufferTexture=Ce,this.useMultisampledRTT=G,this.dispose=ie}function Fl(e,t){function n(n,r=``){let i,a=Te.getTransfer(r);if(n===1009)return e.UNSIGNED_BYTE;if(n===1017)return e.UNSIGNED_SHORT_4_4_4_4;if(n===1018)return e.UNSIGNED_SHORT_5_5_5_1;if(n===35902)return e.UNSIGNED_INT_5_9_9_9_REV;if(n===35899)return e.UNSIGNED_INT_10F_11F_11F_REV;if(n===1010)return e.BYTE;if(n===1011)return e.SHORT;if(n===1012)return e.UNSIGNED_SHORT;if(n===1013)return e.INT;if(n===1014)return e.UNSIGNED_INT;if(n===1015)return e.FLOAT;if(n===1016)return e.HALF_FLOAT;if(n===1021)return e.ALPHA;if(n===1022)return e.RGB;if(n===1023)return e.RGBA;if(n===1026)return e.DEPTH_COMPONENT;if(n===1027)return e.DEPTH_STENCIL;if(n===1028)return e.RED;if(n===1029)return e.RED_INTEGER;if(n===1030)return e.RG;if(n===1031)return e.RG_INTEGER;if(n===1033)return e.RGBA_INTEGER;if(n===33776||n===33777||n===33778||n===33779){if(a===`srgb`){if(i=t.get(`WEBGL_compressed_texture_s3tc_srgb`),i!==null){if(n===33776)return i.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(n===33777)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(n===33778)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(n===33779)return i.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null}else if(i=t.get(`WEBGL_compressed_texture_s3tc`),i!==null){if(n===33776)return i.COMPRESSED_RGB_S3TC_DXT1_EXT;if(n===33777)return i.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(n===33778)return i.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(n===33779)return i.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null}if(n===35840||n===35841||n===35842||n===35843){if(i=t.get(`WEBGL_compressed_texture_pvrtc`),i!==null){if(n===35840)return i.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(n===35841)return i.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(n===35842)return i.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(n===35843)return i.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null}if(n===36196||n===37492||n===37496||n===37488||n===37489||n===37490||n===37491){if(i=t.get(`WEBGL_compressed_texture_etc`),i!==null){if(n===36196||n===37492)return a===`srgb`?i.COMPRESSED_SRGB8_ETC2:i.COMPRESSED_RGB8_ETC2;if(n===37496)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:i.COMPRESSED_RGBA8_ETC2_EAC;if(n===37488)return i.COMPRESSED_R11_EAC;if(n===37489)return i.COMPRESSED_SIGNED_R11_EAC;if(n===37490)return i.COMPRESSED_RG11_EAC;if(n===37491)return i.COMPRESSED_SIGNED_RG11_EAC}else return null}if(n===37808||n===37809||n===37810||n===37811||n===37812||n===37813||n===37814||n===37815||n===37816||n===37817||n===37818||n===37819||n===37820||n===37821){if(i=t.get(`WEBGL_compressed_texture_astc`),i!==null){if(n===37808)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:i.COMPRESSED_RGBA_ASTC_4x4_KHR;if(n===37809)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:i.COMPRESSED_RGBA_ASTC_5x4_KHR;if(n===37810)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:i.COMPRESSED_RGBA_ASTC_5x5_KHR;if(n===37811)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:i.COMPRESSED_RGBA_ASTC_6x5_KHR;if(n===37812)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:i.COMPRESSED_RGBA_ASTC_6x6_KHR;if(n===37813)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:i.COMPRESSED_RGBA_ASTC_8x5_KHR;if(n===37814)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:i.COMPRESSED_RGBA_ASTC_8x6_KHR;if(n===37815)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:i.COMPRESSED_RGBA_ASTC_8x8_KHR;if(n===37816)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:i.COMPRESSED_RGBA_ASTC_10x5_KHR;if(n===37817)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:i.COMPRESSED_RGBA_ASTC_10x6_KHR;if(n===37818)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:i.COMPRESSED_RGBA_ASTC_10x8_KHR;if(n===37819)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:i.COMPRESSED_RGBA_ASTC_10x10_KHR;if(n===37820)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:i.COMPRESSED_RGBA_ASTC_12x10_KHR;if(n===37821)return a===`srgb`?i.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:i.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null}if(n===36492||n===36494||n===36495){if(i=t.get(`EXT_texture_compression_bptc`),i!==null){if(n===36492)return a===`srgb`?i.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:i.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(n===36494)return i.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(n===36495)return i.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null}if(n===36283||n===36284||n===36285||n===36286){if(i=t.get(`EXT_texture_compression_rgtc`),i!==null){if(n===36283)return i.COMPRESSED_RED_RGTC1_EXT;if(n===36284)return i.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(n===36285)return i.COMPRESSED_RED_GREEN_RGTC2_EXT;if(n===36286)return i.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null}return n===1020?e.UNSIGNED_INT_24_8:e[n]===void 0?null:e[n]}return{convert:n}}var Il=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,Ll=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`,Rl=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t){if(this.texture===null){let n=new Dr(e.texture);(e.depthNear!==t.depthNear||e.depthFar!==t.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=n}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,n=new da({vertexShader:Il,fragmentShader:Ll,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new Zn(new Qi(20,20),n)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},zl=class extends se{constructor(e,t){super();let n=this,r=null,i=1,a=null,o=`local-floor`,c=1,u=null,d=null,f=null,p=null,v=null,y=null,b=typeof XRWebGLBinding<`u`,x=new Rl,S={},C=t.getContextAttributes(),w=null,T=null,E=[],D=[],O=new H,k=null,A=null,ee=new no;ee.viewport=new Fe;let j=new no;j.viewport=new Fe;let M=[ee,j],N=new lo,P=null,te=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(e){let t=E[e];return t===void 0&&(t=new gt,E[e]=t),t.getTargetRaySpace()},this.getControllerGrip=function(e){let t=E[e];return t===void 0&&(t=new gt,E[e]=t),t.getGripSpace()},this.getHand=function(e){let t=E[e];return t===void 0&&(t=new gt,E[e]=t),t.getHandSpace()};function F(e){let t=D.indexOf(e.inputSource);if(t===-1)return;let n=E[t];n!==void 0&&(n.update(e.inputSource,e.frame,u||a),n.dispatchEvent({type:e.type,data:e.inputSource}))}function I(){r.removeEventListener(`select`,F),r.removeEventListener(`selectstart`,F),r.removeEventListener(`selectend`,F),r.removeEventListener(`squeeze`,F),r.removeEventListener(`squeezestart`,F),r.removeEventListener(`squeezeend`,F),r.removeEventListener(`end`,I),r.removeEventListener(`inputsourceschange`,ne);for(let e=0;e<E.length;e++){let t=D[e];t!==null&&(D[e]=null,E[e].disconnect(t))}P=null,te=null,x.reset();for(let e in S)delete S[e];if(e.setRenderTarget(w),v=null,p=null,f=null,r=null,T=null,B.stop(),n.isPresenting=!1,e.setPixelRatio(k),e.setSize(O.width,O.height,!1),A!==null){let e=A.camera;e.fov=A.fov,e.zoom=A.zoom,e.updateProjectionMatrix(),A=null}n.dispatchEvent({type:`sessionend`})}this.setFramebufferScaleFactor=function(e){i=e,n.isPresenting===!0&&R(`WebXRManager: Cannot change framebuffer scale while presenting.`)},this.setReferenceSpaceType=function(e){o=e,n.isPresenting===!0&&R(`WebXRManager: Cannot change reference space type while presenting.`)},this.getReferenceSpace=function(){return u||a},this.setReferenceSpace=function(e){u=e},this.getBaseLayer=function(){return p===null?v:p},this.getBinding=function(){return f===null&&b&&(f=new XRWebGLBinding(r,t)),f},this.getFrame=function(){return y},this.getSession=function(){return r},this.setSession=async function(d){if(r=d,r!==null){if(w=e.getRenderTarget(),r.addEventListener(`select`,F),r.addEventListener(`selectstart`,F),r.addEventListener(`selectend`,F),r.addEventListener(`squeeze`,F),r.addEventListener(`squeezestart`,F),r.addEventListener(`squeezeend`,F),r.addEventListener(`end`,I),r.addEventListener(`inputsourceschange`,ne),C.xrCompatible!==!0&&await t.makeXRCompatible(),k=e.getPixelRatio(),e.getSize(O),b&&`createProjectionLayer`in XRWebGLBinding.prototype){let n=null,a=null,o=null;C.depth&&(o=C.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,n=C.stencil?_:g,a=C.stencil?m:l);let c={colorFormat:t.RGBA8,depthFormat:o,scaleFactor:i};f=this.getBinding(),p=f.createProjectionLayer(c),r.updateRenderState({layers:[p]}),e.setPixelRatio(1),e.setSize(p.textureWidth,p.textureHeight,!1),T=new Le(p.textureWidth,p.textureHeight,{format:h,type:s,depthTexture:new Tr(p.textureWidth,p.textureHeight,a,void 0,void 0,void 0,void 0,void 0,void 0,n),stencilBuffer:C.stencil,colorSpace:e.outputColorSpace,samples:C.antialias?4:0,resolveDepthBuffer:p.ignoreDepthValues===!1,resolveStencilBuffer:p.ignoreDepthValues===!1,storeMultisampledDepthBuffer:p.ignoreDepthValues===!1,storeMultisampledStencilBuffer:p.ignoreDepthValues===!1})}else{let n={antialias:C.antialias,alpha:!0,depth:C.depth,stencil:C.stencil,framebufferScaleFactor:i};v=new XRWebGLLayer(r,t,n),r.updateRenderState({baseLayer:v}),e.setPixelRatio(1),e.setSize(v.framebufferWidth,v.framebufferHeight,!1),T=new Le(v.framebufferWidth,v.framebufferHeight,{format:h,type:s,colorSpace:e.outputColorSpace,stencilBuffer:C.stencil,resolveDepthBuffer:v.ignoreDepthValues===!1,resolveStencilBuffer:v.ignoreDepthValues===!1,storeMultisampledDepthBuffer:v.ignoreDepthValues===!1,storeMultisampledStencilBuffer:v.ignoreDepthValues===!1})}T.isXRRenderTarget=!0,this.setFoveation(c),u=null,a=await r.requestReferenceSpace(o),B.setContext(r),B.start(),n.isPresenting=!0,n.dispatchEvent({type:`sessionstart`})}},this.getEnvironmentBlendMode=function(){if(r!==null)return r.environmentBlendMode},this.getDepthTexture=function(){return x.getDepthTexture()};function ne(e){for(let t=0;t<e.removed.length;t++){let n=e.removed[t],r=D.indexOf(n);r>=0&&(D[r]=null,E[r].disconnect(n))}for(let t=0;t<e.added.length;t++){let n=e.added[t],r=D.indexOf(n);if(r===-1){for(let e=0;e<E.length;e++)if(e>=D.length){D.push(n),r=e;break}else if(D[e]===null){D[e]=n,r=e;break}if(r===-1)break}let i=E[r];i&&i.connect(n)}}function re(e,t){t===null?e.matrixWorld.copy(e.matrix):e.matrixWorld.multiplyMatrices(t.matrixWorld,e.matrix),e.matrixWorldInverse.copy(e.matrixWorld).invert()}this.updateCamera=function(e){if(r===null)return;let t=e.near,n=e.far;x.texture!==null&&(x.depthNear>0&&(t=x.depthNear),x.depthFar>0&&(n=x.depthFar)),N.near=j.near=ee.near=t,N.far=j.far=ee.far=n,(P!==N.near||te!==N.far)&&(r.updateRenderState({depthNear:N.near,depthFar:N.far}),P=N.near,te=N.far),N.layers.mask=e.layers.mask|6,ee.layers.mask=N.layers.mask&-5,j.layers.mask=N.layers.mask&-3;let i=e.parent,a=N.cameras;re(N,i);for(let e=0;e<a.length;e++)re(a[e],i);N.projectionMatrix.copy(ee.projectionMatrix),N.projectionMatrixInverse.copy(ee.projectionMatrixInverse),A===null&&e.isPerspectiveCamera&&(A={camera:e,fov:e.fov,zoom:e.zoom}),ie(e,N,i)};function ie(e,t,n){n===null?e.matrix.copy(t.matrixWorld):(e.matrix.copy(n.matrixWorld),e.matrix.invert(),e.matrix.multiply(t.matrixWorld)),e.matrix.decompose(e.position,e.quaternion,e.scale),e.updateMatrixWorld(!0),e.projectionMatrix.copy(t.projectionMatrix),e.projectionMatrixInverse.copy(t.projectionMatrixInverse),e.isPerspectiveCamera&&(e.fov=ue*2*Math.atan(1/e.projectionMatrix.elements[5]),e.zoom=1)}this.getCamera=function(){return N},this.getFoveation=function(){if(p!==null||v!==null)return c},this.setFoveation=function(e){c=e,p!==null&&(p.fixedFoveation=e),v!==null&&v.fixedFoveation!==void 0&&(v.fixedFoveation=e)},this.hasDepthSensing=function(){return x.texture!==null},this.getDepthSensingMesh=function(){return x.getMesh(N)},this.getCameraTexture=function(e){return S[e]};let L=null;function z(t,i){if(d=i.getViewerPose(u||a),y=i,d!==null){let t=d.views;v!==null&&(e.setRenderTargetFramebuffer(T,v.framebuffer),e.setRenderTarget(T));let i=!1;t.length!==N.cameras.length&&(N.cameras.length=0,i=!0);for(let n=0;n<t.length;n++){let r=t[n],a=null;if(v!==null)a=v.getViewport(r);else{let t=f.getViewSubImage(p,r);a=t.viewport,n===0&&(e.setRenderTargetTextures(T,t.colorTexture,t.depthStencilTexture),e.setRenderTarget(T))}let o=M[n];o===void 0&&(o=new no,o.layers.enable(n),o.viewport=new Fe,M[n]=o),o.matrix.fromArray(r.transform.matrix),o.matrix.decompose(o.position,o.quaternion,o.scale),o.projectionMatrix.fromArray(r.projectionMatrix),o.projectionMatrixInverse.copy(o.projectionMatrix).invert(),o.viewport.set(a.x,a.y,a.width,a.height),n===0&&(N.matrix.copy(o.matrix),N.matrix.decompose(N.position,N.quaternion,N.scale)),i===!0&&N.cameras.push(o)}let a=r.enabledFeatures;if(a&&a.includes(`depth-sensing`)&&r.depthUsage==`gpu-optimized`&&b){f=n.getBinding();let e=f.getDepthInformation(t[0]);e&&e.isValid&&e.texture&&x.init(e,r.renderState)}if(a&&a.includes(`camera-access`)&&b){e.state.unbindTexture(),f=n.getBinding();for(let e=0;e<t.length;e++){let n=t[e].camera;if(n){let e=S[n];e||(e=new Dr,S[n]=e);let t=f.getCameraImage(n);e.sourceTexture=t}}}}for(let e=0;e<E.length;e++){let t=D[e],n=E[e];t!==null&&n!==void 0&&n.update(t,i,u||a)}L&&L(t,i),i.detectedPlanes&&n.dispatchEvent({type:`planesdetected`,data:i}),y=null}let B=new jo;B.setAnimationLoop(z),this.setAnimationLoop=function(e){L=e},this.dispose=function(){}}},Bl=new ze,Vl=new W;Vl.set(-1,0,0,0,1,0,0,0,1);function Hl(e,t){function n(e,t){e.matrixAutoUpdate===!0&&e.updateMatrix(),t.value.copy(e.matrix)}function r(t,n){n.color.getRGB(t.fogColor.value,sa(e)),n.isFog?(t.fogNear.value=n.near,t.fogFar.value=n.far):n.isFogExp2&&(t.fogDensity.value=n.density)}function i(e,t,n,r,i){t.isNodeMaterial?t.uniformsNeedUpdate=!1:t.isMeshBasicMaterial?a(e,t):t.isMeshLambertMaterial?(a(e,t),t.envMap&&(e.envMapIntensity.value=t.envMapIntensity)):t.isMeshToonMaterial?(a(e,t),d(e,t)):t.isMeshPhongMaterial?(a(e,t),u(e,t),t.envMap&&(e.envMapIntensity.value=t.envMapIntensity)):t.isMeshStandardMaterial?(a(e,t),f(e,t),t.isMeshPhysicalMaterial&&p(e,t,i)):t.isMeshMatcapMaterial?(a(e,t),m(e,t)):t.isMeshDepthMaterial?a(e,t):t.isMeshDistanceMaterial?(a(e,t),h(e,t)):t.isMeshNormalMaterial?a(e,t):t.isLineBasicMaterial?(o(e,t),t.isLineDashedMaterial&&s(e,t)):t.isPointsMaterial?c(e,t,n,r):t.isSpriteMaterial?l(e,t):t.isShadowMaterial?(e.color.value.copy(t.color),e.opacity.value=t.opacity):t.isShaderMaterial&&(t.uniformsNeedUpdate=!1)}function a(e,r){e.opacity.value=r.opacity,r.color&&e.diffuse.value.copy(r.color),r.emissive&&e.emissive.value.copy(r.emissive).multiplyScalar(r.emissiveIntensity),r.map&&(e.map.value=r.map,n(r.map,e.mapTransform)),r.alphaMap&&(e.alphaMap.value=r.alphaMap,n(r.alphaMap,e.alphaMapTransform)),r.bumpMap&&(e.bumpMap.value=r.bumpMap,n(r.bumpMap,e.bumpMapTransform),e.bumpScale.value=r.bumpScale,r.side===1&&(e.bumpScale.value*=-1)),r.normalMap&&(e.normalMap.value=r.normalMap,n(r.normalMap,e.normalMapTransform),e.normalScale.value.copy(r.normalScale),r.side===1&&e.normalScale.value.negate()),r.displacementMap&&(e.displacementMap.value=r.displacementMap,n(r.displacementMap,e.displacementMapTransform),e.displacementScale.value=r.displacementScale,e.displacementBias.value=r.displacementBias),r.emissiveMap&&(e.emissiveMap.value=r.emissiveMap,n(r.emissiveMap,e.emissiveMapTransform)),r.specularMap&&(e.specularMap.value=r.specularMap,n(r.specularMap,e.specularMapTransform)),r.alphaTest>0&&(e.alphaTest.value=r.alphaTest);let i=t.get(r),a=i.envMap,o=i.envMapRotation;a&&(e.envMap.value=a,e.envMapRotation.value.setFromMatrix4(Bl.makeRotationFromEuler(o)).transpose(),a.isCubeTexture&&a.isRenderTargetTexture===!1&&e.envMapRotation.value.premultiply(Vl),e.reflectivity.value=r.reflectivity,e.ior.value=r.ior,e.refractionRatio.value=r.refractionRatio),r.lightMap&&(e.lightMap.value=r.lightMap,e.lightMapIntensity.value=r.lightMapIntensity,n(r.lightMap,e.lightMapTransform)),r.aoMap&&(e.aoMap.value=r.aoMap,e.aoMapIntensity.value=r.aoMapIntensity,n(r.aoMap,e.aoMapTransform))}function o(e,t){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,t.map&&(e.map.value=t.map,n(t.map,e.mapTransform))}function s(e,t){e.dashSize.value=t.dashSize,e.totalSize.value=t.dashSize+t.gapSize,e.scale.value=t.scale}function c(e,t,r,i){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,e.size.value=t.size*r,e.scale.value=i*.5,t.map&&(e.map.value=t.map,n(t.map,e.uvTransform)),t.alphaMap&&(e.alphaMap.value=t.alphaMap,n(t.alphaMap,e.alphaMapTransform)),t.alphaTest>0&&(e.alphaTest.value=t.alphaTest)}function l(e,t){e.diffuse.value.copy(t.color),e.opacity.value=t.opacity,e.rotation.value=t.rotation,t.map&&(e.map.value=t.map,n(t.map,e.mapTransform)),t.alphaMap&&(e.alphaMap.value=t.alphaMap,n(t.alphaMap,e.alphaMapTransform)),t.alphaTest>0&&(e.alphaTest.value=t.alphaTest)}function u(e,t){e.specular.value.copy(t.specular),e.shininess.value=Math.max(t.shininess,1e-4)}function d(e,t){t.gradientMap&&(e.gradientMap.value=t.gradientMap)}function f(e,t){e.metalness.value=t.metalness,t.metalnessMap&&(e.metalnessMap.value=t.metalnessMap,n(t.metalnessMap,e.metalnessMapTransform)),e.roughness.value=t.roughness,t.roughnessMap&&(e.roughnessMap.value=t.roughnessMap,n(t.roughnessMap,e.roughnessMapTransform)),t.envMap&&(e.envMapIntensity.value=t.envMapIntensity)}function p(e,t,r){e.ior.value=t.ior,t.diffuseRoughness>0&&(e.diffuseRoughness.value=t.diffuseRoughness,t.diffuseRoughnessMap&&(e.diffuseRoughnessMap.value=t.diffuseRoughnessMap,n(t.diffuseRoughnessMap,e.diffuseRoughnessMapTransform))),t.sheen>0&&(e.sheenColor.value.copy(t.sheenColor).multiplyScalar(t.sheen),e.sheenRoughness.value=t.sheenRoughness,t.sheenColorMap&&(e.sheenColorMap.value=t.sheenColorMap,n(t.sheenColorMap,e.sheenColorMapTransform)),t.sheenRoughnessMap&&(e.sheenRoughnessMap.value=t.sheenRoughnessMap,n(t.sheenRoughnessMap,e.sheenRoughnessMapTransform))),t.clearcoat>0&&(e.clearcoat.value=t.clearcoat,e.clearcoatRoughness.value=t.clearcoatRoughness,t.clearcoatMap&&(e.clearcoatMap.value=t.clearcoatMap,n(t.clearcoatMap,e.clearcoatMapTransform)),t.clearcoatRoughnessMap&&(e.clearcoatRoughnessMap.value=t.clearcoatRoughnessMap,n(t.clearcoatRoughnessMap,e.clearcoatRoughnessMapTransform)),t.clearcoatNormalMap&&(e.clearcoatNormalMap.value=t.clearcoatNormalMap,n(t.clearcoatNormalMap,e.clearcoatNormalMapTransform),e.clearcoatNormalScale.value.copy(t.clearcoatNormalScale),t.side===1&&e.clearcoatNormalScale.value.negate())),t.dispersion>0&&(e.dispersion.value=t.dispersion),t.retroreflectivity>0&&(e.retroreflectivity.value=t.retroreflectivity),t.iridescence>0&&(e.iridescence.value=t.iridescence,e.iridescenceIOR.value=t.iridescenceIOR,e.iridescenceThicknessMinimum.value=t.iridescenceThicknessMinimum,e.iridescenceThicknessMaximum.value=t.iridescenceThicknessMaximum,t.iridescenceMap&&(e.iridescenceMap.value=t.iridescenceMap,n(t.iridescenceMap,e.iridescenceMapTransform)),t.iridescenceThicknessMap&&(e.iridescenceThicknessMap.value=t.iridescenceThicknessMap,n(t.iridescenceThicknessMap,e.iridescenceThicknessMapTransform))),t.transmission>0&&(e.transmission.value=t.transmission,e.transmissionSamplerMap.value=r.texture,e.transmissionSamplerSize.value.set(r.width,r.height),t.transmissionMap&&(e.transmissionMap.value=t.transmissionMap,n(t.transmissionMap,e.transmissionMapTransform)),e.thickness.value=t.thickness,t.thicknessMap&&(e.thicknessMap.value=t.thicknessMap,n(t.thicknessMap,e.thicknessMapTransform)),e.attenuationDistance.value=t.attenuationDistance,e.attenuationColor.value.copy(t.attenuationColor)),t.anisotropy>0&&(e.anisotropyVector.value.set(t.anisotropy*Math.cos(t.anisotropyRotation),t.anisotropy*Math.sin(t.anisotropyRotation)),t.anisotropyMap&&(e.anisotropyMap.value=t.anisotropyMap,n(t.anisotropyMap,e.anisotropyMapTransform))),e.specularIntensity.value=t.specularIntensity,e.specularColor.value.copy(t.specularColor),t.specularColorMap&&(e.specularColorMap.value=t.specularColorMap,n(t.specularColorMap,e.specularColorMapTransform)),t.specularIntensityMap&&(e.specularIntensityMap.value=t.specularIntensityMap,n(t.specularIntensityMap,e.specularIntensityMapTransform))}function m(e,t){t.matcap&&(e.matcap.value=t.matcap)}function h(e,n){let r=t.get(n).light;e.referencePosition.value.setFromMatrixPosition(r.matrixWorld),e.nearDistance.value=r.shadow.camera.near,e.farDistance.value=r.shadow.camera.far}return{refreshFogUniforms:r,refreshMaterialUniforms:i}}function Ul(e,t,n,r){let i={},a={};function o(e,t){let n=t.program;r.uniformBlockBinding(e,n,i[e.id])}function s(e,n){let o=i[e.id];o===void 0&&(m(e),o=c(e),i[e.id]=o,e.addEventListener(`dispose`,g));let s=n.program;r.updateUBOMapping(e,s);let u=t.render.frame;a[e.id]!==u&&(l(e),a[e.id]=u)}function c(t){let n=e.createBuffer(),r=t.__size,i=t.usage;return e.bindBuffer(e.UNIFORM_BUFFER,n),e.bufferData(e.UNIFORM_BUFFER,r,i),e.bindBuffer(e.UNIFORM_BUFFER,null),n}function l(t){let n=i[t.id],r=t.uniforms,a=t.__cache;e.bindBuffer(e.UNIFORM_BUFFER,n);for(let e=0,t=r.length;e<t;e++){let t=r[e];if(Array.isArray(t))for(let n=0,r=t.length;n<r;n++)u(t[n],e,n,a);else u(t,e,0,a)}e.bindBuffer(e.UNIFORM_BUFFER,null)}function u(t,n,r,i){if(f(t,n,r,i)===!0){let n=t.__offset,r=t.value;if(Array.isArray(r)){let e=0;for(let n=0;n<r.length;n++){let i=r[n],a=h(i,!0);d(i,t.__data,e),e+=a.storage/Float32Array.BYTES_PER_ELEMENT}}else d(r,t.__data,0);e.bufferSubData(e.UNIFORM_BUFFER,n,t.__data)}}function d(e,t,n){typeof e==`number`||typeof e==`boolean`?t[n]=e:e.isMatrix3?(t[n]=e.elements[0],t[n+1]=e.elements[1],t[n+2]=e.elements[2],t[n+3]=0,t[n+4]=e.elements[3],t[n+5]=e.elements[4],t[n+6]=e.elements[5],t[n+7]=0,t[n+8]=e.elements[6],t[n+9]=e.elements[7],t[n+10]=e.elements[8],t[n+11]=0):ArrayBuffer.isView(e)?t.set(e.subarray(0,t.length-n),n):e.toArray(t,n)}function f(e,t,n,r){let i=e.value,a=t+`_`+n;if(Array.isArray(i)){r[a]===void 0&&(r[a]=[]);let e=r[a],t=!1;for(let n=0;n<i.length;n++)p(i[n],e,n)===!0&&(t=!0);return t}return p(i,r,a)}function p(e,t,n){if(t[n]===void 0)return t[n]=typeof e==`number`||typeof e==`boolean`?e:ArrayBuffer.isView(e)?e.slice():e.clone(),!0;{let r=t[n];if(typeof e==`number`||typeof e==`boolean`){if(r!==e)return t[n]=e,!0}else if(ArrayBuffer.isView(e))return!0;else if(r.equals(e)===!1)return r.copy(e),!0}return!1}function m(e){let t=e.uniforms,n=0;for(let e=0,r=t.length;e<r;e++){let r=Array.isArray(t[e])?t[e]:[t[e]];for(let i=0,a=r.length;i<a;i++){let a=r[i],o=Array.isArray(a.value)?a.value:[a.value],s=Array.isArray(t[e])||Array.isArray(a.value),c=n;for(let e=0,t=o.length;e<t;e++){let t=o[e],r=h(t,s),i=n%16,a=i%r.boundary,l=i+a;n+=a,l!==0&&16-l<r.storage&&(n+=16-l),e===0&&(c=n),n+=r.storage}a.__data=new(a.type===`int`?Int32Array:a.type===`uint`?Uint32Array:Float32Array)((n-c)/Float32Array.BYTES_PER_ELEMENT),a.__offset=c}}let r=n%16;return r>0&&(n+=16-r),e.__size=n,e.__cache={},this}function h(e,t){let n={boundary:0,storage:0};return typeof e==`number`||typeof e==`boolean`?(n.boundary=4,n.storage=4):e.isVector2?(n.boundary=8,n.storage=8):e.isVector3||e.isColor?(n.boundary=16,n.storage=12):e.isVector4?(n.boundary=16,n.storage=16):e.isMatrix3?(n.boundary=16,n.storage=48):e.isMatrix4?(n.boundary=16,n.storage=64):e.isTexture?R(`WebGLRenderer: Texture samplers can not be part of an uniforms group.`):ArrayBuffer.isView(e)?(n.boundary=16,n.storage=e.byteLength):R(`WebGLRenderer: Unsupported uniform value type.`,e),t===!0&&(n.boundary=16,n.storage=Math.ceil(n.storage/16)*16),n}function g(t){let n=t.target;n.removeEventListener(`dispose`,g),e.deleteBuffer(i[n.id]),delete i[n.id],delete a[n.id]}function _(){for(let t in i)e.deleteBuffer(i[t]);i={},a={}}return{bind:o,update:s,dispose:_}}var Wl=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),Gl=null;function Kl(){return Gl===null&&(Gl=new er(Wl,16,16,b,d),Gl.name=`DFG_LUT`,Gl.minFilter=a,Gl.magFilter=a,Gl.wrapS=t,Gl.wrapT=t,Gl.generateMipmaps=!1,Gl.needsUpdate=!0),Gl}var ql=class{constructor(e={}){let{canvas:t=ne(),context:n=null,depth:r=!0,stencil:i=!1,alpha:a=!1,antialias:u=!1,premultipliedAlpha:h=!0,preserveDrawingBuffer:g=!1,powerPreference:_=`default`,failIfMajorPerformanceCaveat:v=!1,reversedDepthBuffer:b=!1,outputBufferType:C=s}=e;this.isWebGLRenderer=!0;let w;if(n!==null){if(typeof WebGLRenderingContext<`u`&&n instanceof WebGLRenderingContext)throw Error(`THREE.WebGLRenderer: WebGL 1 is not supported since r163.`);w=n.getContextAttributes().alpha}else w=a;let T=C,E=new Set([S,x,y]),D=new Set([s,l,c,m,f,p]),O=new Uint32Array(4),k=new Int32Array(4),ee={textures:[],min:[],max:[],resolution:[],intensity:[]},j=null,M=null,N=[],te=[],F=null;this.domElement=t,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=0,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let I=this,re=!1,L=null,B=null,oe=null,se=null;this._outputColorSpace=A;let ce=0,le=0,ue=null,de=-1,V=null,fe=new Fe,pe=new Fe,me=null,he=new J(0),ge=0,_e=t.width,H=t.height,ve=1,ye=null,be=null,W=new Fe(0,0,_e,H),xe=new Fe(0,0,_e,H),Se=!1,Ce=new pr,we=new hr,Ee=!1,De=!1,Oe=new ze,ke=new U,Ae=new Fe,je={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},Me=!1;function Ne(){return ue===null?ve:1}let G=n;function Pe(e,n){return t.getContext(e,n)}let Ie,Re,K,Be,q,Ve,He,Ue,We,Ge,Ke,qe,Je,Ye,Xe,Ze,Qe,$e,et,tt,nt,rt,it;try{let e={alpha:!0,depth:r,stencil:i,antialias:u,premultipliedAlpha:h,preserveDrawingBuffer:g,powerPreference:_,failIfMajorPerformanceCaveat:v};if(`setAttribute`in t&&t.setAttribute(`data-engine`,`three.js r188`),t.addEventListener(`webglcontextlost`,st,!1),t.addEventListener(`webglcontextrestored`,ct,!1),t.addEventListener(`webglcontextcreationerror`,lt,!1),G===null){let t=`webgl2`;if(G=Pe(t,e),G===null)throw Pe(t)?Error(`THREE.WebGLRenderer: Error creating WebGL context with your selected attributes.`):Error(`THREE.WebGLRenderer: Error creating WebGL context.`)}at()}catch(e){throw t.removeEventListener(`webglcontextlost`,st,!1),t.removeEventListener(`webglcontextrestored`,ct,!1),t.removeEventListener(`webglcontextcreationerror`,lt,!1),z(`WebGLRenderer: `+e.message),e}function at(){Ie=new ps(G),Ie.init(),nt=new Fl(G,Ie),Re=new Qo(G,Ie,e,nt),K=new Nl(G,Ie),Re.reversedDepthBuffer&&b&&K.buffers.depth.setReversed(!0),B=G.createFramebuffer(),oe=G.createFramebuffer(),se=G.createFramebuffer(),Be=new gs(G),q=new pl,Ve=new Pl(G,Ie,K,q,Re,nt,Be),He=new fs(I),Ue=new Mo(G),rt=new Xo(G,Ue),We=new ms(G,Ue,Be,rt),Ge=new vs(G,We,Ue,rt,Be),$e=new _s(G,Re,Ve),Xe=new $o(q),Ke=new fl(I,He,Ie,Re,rt,Xe),qe=new Hl(I,q),Je=new _l,Ye=new wl(Ie),Qe=new Yo(I,He,K,Ge,w,h),Ze=new Ml(I,Ge,Re),it=new Ul(G,Be,Re,K),et=new Zo(G,Ie,Be),tt=new hs(G,Ie,Be),Be.programs=Ke.programs,I.capabilities=Re,I.extensions=Ie,I.properties=q,I.renderLists=Je,I.shadowMap=Ze,I.state=K,I.info=Be}T!==1009&&(F=new bs(T,t.width,t.height,u,r,i));let ot=new zl(I,G);this.xr=ot,this.getContext=function(){return G},this.getContextAttributes=function(){return G.getContextAttributes()},this.forceContextLoss=function(){let e=Ie.get(`WEBGL_lose_context`);e&&e.loseContext()},this.forceContextRestore=function(){let e=Ie.get(`WEBGL_lose_context`);e&&e.restoreContext()},this.getPixelRatio=function(){return ve},this.setPixelRatio=function(e){e!==void 0&&e!==ve&&(ve=e,this.setSize(_e,H,!1))},this.getSize=function(e){return e.set(_e,H)},this.setSize=function(e,n,r=!0){ot.isPresenting?R(`WebGLRenderer: Can't change size while VR device is presenting.`):(_e=e,H=n,t.width=Math.floor(e*ve),t.height=Math.floor(n*ve),r===!0&&(t.style.width=e+`px`,t.style.height=n+`px`),F!==null&&F.setSize(t.width,t.height),this.setViewport(0,0,e,n))},this.getDrawingBufferSize=function(e){return e.set(_e*ve,H*ve).floor()},this.setDrawingBufferSize=function(e,n,r){_e=e,H=n,ve=r,t.width=Math.floor(e*r),t.height=Math.floor(n*r),F!==null&&F.setSize(t.width,t.height),this.setViewport(0,0,e,n)},this.setEffects=function(e){if(T===1009)z(`WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.`);else{if(e){for(let t=0;t<e.length;t++)if(e[t].isOutputPass===!0){R(`WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.`);break}}F.setEffects(e||[])}},this.getCurrentViewport=function(e){return e.copy(fe)},this.getViewport=function(e){return e.copy(W)},this.setViewport=function(e,t,n,r){e.isVector4?W.set(e.x,e.y,e.z,e.w):W.set(e,t,n,r),K.viewport(fe.copy(W).multiplyScalar(Ne()).round())},this.getScissor=function(e){return e.copy(xe)},this.setScissor=function(e,t,n,r){e.isVector4?xe.set(e.x,e.y,e.z,e.w):xe.set(e,t,n,r),K.scissor(pe.copy(xe).multiplyScalar(Ne()).round())},this.getScissorTest=function(){return Se},this.setScissorTest=function(e){K.setScissorTest(Se=e)},this.setOpaqueSort=function(e){ye=e},this.setTransparentSort=function(e){be=e},this.getClearColor=function(e){return e.copy(Qe.getClearColor())},this.setClearColor=function(){Qe.setClearColor(...arguments)},this.getClearAlpha=function(){return Qe.getClearAlpha()},this.setClearAlpha=function(){Qe.setClearAlpha(...arguments)},this.clear=function(e=!0,t=!0,n=!0){let r=0;if(e){let e=!1;if(ue!==null){let t=ue.texture.format;e=E.has(t)}if(e){let e=ue.texture.type,t=D.has(e),n=Qe.getClearColor(),r=Qe.getClearAlpha(),i=n.r,a=n.g,o=n.b;t?(O[0]=i,O[1]=a,O[2]=o,O[3]=r,G.clearBufferuiv(G.COLOR,0,O)):(k[0]=i,k[1]=a,k[2]=o,k[3]=r,G.clearBufferiv(G.COLOR,0,k))}else r|=G.COLOR_BUFFER_BIT}t&&(r|=G.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),n&&(r|=G.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),r!==0&&G.clear(r)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(e){e.setRenderer(this),L=e},this.dispose=function(){t.removeEventListener(`webglcontextlost`,st,!1),t.removeEventListener(`webglcontextrestored`,ct,!1),t.removeEventListener(`webglcontextcreationerror`,lt,!1),F!==null&&F.dispose(),Qe.dispose(),Je.dispose(),Ye.dispose(),Ve.dispose(),q.dispose(),He.dispose(),Ge.dispose(),We.dispose(),rt.dispose(),it.dispose(),Ke.dispose(),ot.dispose(),ot.removeEventListener(`sessionstart`,gt),ot.removeEventListener(`sessionend`,_t),vt.stop()};function st(e){e.preventDefault(),ie(`WebGLRenderer: Context Lost.`),re=!0}function ct(){ie(`WebGLRenderer: Context Restored.`),re=!1;let e=Be.autoReset,t=Ze.enabled,n=Ze.autoUpdate,r=Ze.needsUpdate,i=Ze.type;at(),Be.autoReset=e,Ze.enabled=t,Ze.autoUpdate=n,Ze.needsUpdate=r,Ze.type=i}function lt(e){z(`WebGLRenderer: A WebGL context could not be created. Reason: `,e.statusMessage)}function ut(e){let t=e.target;t.removeEventListener(`dispose`,ut),dt(t)}function dt(e){ft(e),q.remove(e)}function ft(e){let t=q.get(e).programs;t!==void 0&&(t.forEach(function(e){Ke.releaseProgram(e)}),(e.isShaderMaterial||e.isNodeMaterial)&&Ke.releaseShaderCache(e))}this.renderBufferDirect=function(e,t,n,r,i,a){t===null&&(t=je);let o=i.isMesh&&i.matrixWorld.determinantAffine()<0,s=kt(e,t,n,r,i);K.setMaterial(r,o);let c=n.index,l=1;if(r.wireframe===!0){if(c=We.getWireframeAttribute(n),c===void 0)return;l=2}let u=n.drawRange,d=n.attributes.position,f=u.start*l,p=(u.start+u.count)*l;a!==null&&(f=Math.max(f,a.start*l),p=Math.min(p,(a.start+a.count)*l)),c===null?d!=null&&(f=Math.max(f,0),p=Math.min(p,d.count)):(f=Math.max(f,0),p=Math.min(p,c.count));let m=p-f;if(m<0||m===1/0)return;rt.setup(i,r,s,n,c);let h,g=et;if(c!==null&&(h=Ue.get(c),g=tt,g.setIndex(h)),i.isMesh)r.wireframe===!0?(K.setLineWidth(r.wireframeLinewidth*Ne()),g.setMode(G.LINES)):g.setMode(G.TRIANGLES);else if(i.isLine){let e=r.linewidth;e===void 0&&(e=1),K.setLineWidth(e*Ne()),i.isLineSegments?g.setMode(G.LINES):i.isLineLoop?g.setMode(G.LINE_LOOP):g.setMode(G.LINE_STRIP)}else i.isPoints?g.setMode(G.POINTS):i.isSprite&&g.setMode(G.TRIANGLES);if(i.isBatchedMesh){if(Ie.get(`WEBGL_multi_draw`))g.renderMultiDraw(i._multiDrawStarts,i._multiDrawCounts,i._multiDrawCount);else{let e=i._multiDrawStarts,t=i._multiDrawCounts,n=i._multiDrawCount,a=c?Ue.get(c).bytesPerElement:1,o=q.get(r).currentProgram.getUniforms();for(let r=0;r<n;r++)o.setValue(G,`_gl_DrawID`,r),g.render(e[r]/a,t[r])}}else if(i.isInstancedMesh)g.renderInstances(f,m,i.count);else if(n.isInstancedBufferGeometry){let e=n._maxInstanceCount===void 0?1/0:n._maxInstanceCount,t=Math.min(n.instanceCount,e);g.renderInstances(f,m,t)}else g.render(f,m)};function pt(e,t,n,r){L!==null&&e.isNodeMaterial&&L.setObject(r,e),Ee===!0&&Xe.setState(e,n,!1),e.transparent===!0&&e.side===2&&e.forceSinglePass===!1?(e.side=1,e.needsUpdate=!0,Tt(e,t,r),e.side=0,e.needsUpdate=!0,Tt(e,t,r),e.side=2):Tt(e,t,r)}this.compile=function(e,t,n=null){n===null&&(n=e),L!==null&&L.renderStart(e,t,n),M=Ye.get(n),M.init(t),te.push(M),n.traverseVisible(function(e){e.isLight&&e.layers.test(t.layers)&&(M.pushLight(e),e.castShadow&&M.pushShadow(e))}),e!==n&&e.traverseVisible(function(e){e.isLight&&e.layers.test(t.layers)&&(M.pushLight(e),e.castShadow&&M.pushShadow(e))}),M.setupLights(),L!==null&&L.updateLights(M.state.lightsArray),De=this.localClippingEnabled,Ee=Xe.init(this.clippingPlanes,De),Ee===!0&&Xe.setGlobalState(this.clippingPlanes,t),L!==null&&Ze.render(M.state.shadowsArray,n,t);let r=new Set;return e.traverse(function(e){if(!(e.isMesh||e.isPoints||e.isLine||e.isSprite))return;let i=e.material;if(i){if(Array.isArray(i))for(let a=0;a<i.length;a++){let o=i[a];pt(o,n,t,e),r.add(o)}else pt(i,n,t,e),r.add(i)}}),M=te.pop(),L!==null&&L.renderEnd(),r},this.compileAsync=function(e,t,n=null){let r=this.compile(e,t,n);return new Promise(t=>{function n(){r.forEach(function(e){let t=q.get(e).currentProgram;(t===void 0||t.isReady())&&r.delete(e)}),r.size===0?t(e):setTimeout(n,10)}Ie.get(`KHR_parallel_shader_compile`)===null?setTimeout(n,10):n()})};let mt=null;function ht(e){mt&&mt(e)}function gt(){vt.stop()}function _t(){vt.start()}let vt=new jo;vt.setAnimationLoop(ht),typeof self<`u`&&vt.setContext(self),this.setAnimationLoop=function(e){mt=e,ot.setAnimationLoop(e),e===null?vt.stop():vt.start()},ot.addEventListener(`sessionstart`,gt),ot.addEventListener(`sessionend`,_t),this.render=function(e,t){if(t!==void 0&&t.isCamera!==!0){z(`WebGLRenderer.render: camera is not an instance of THREE.Camera.`);return}if(re===!0)return;L!==null&&L.renderStart(e,t);let n=ot.enabled===!0&&ot.isPresenting===!0,r=F!==null&&(ue===null||n)&&F.begin(I,ue);if(e.matrixWorldAutoUpdate===!0&&e.updateMatrixWorld(),t.parent===null&&t.matrixWorldAutoUpdate===!0&&t.updateMatrixWorld(),ot.enabled===!0&&ot.isPresenting===!0&&(F===null||F.isCompositing()===!1)&&(ot.cameraAutoUpdate===!0&&ot.updateCamera(t),t=ot.getCamera()),e.isScene===!0&&e.onBeforeRender(I,e,t,ue),M=Ye.get(e,te.length),M.init(t),M.state.textureUnits=Ve.getTextureUnits(),te.push(M),Oe.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),t.isArrayCamera?we.setFromArrayCamera(t):Ce.setFromProjectionMatrix(Oe,P,t.reversedDepth),De=this.localClippingEnabled,Ee=Xe.init(this.clippingPlanes,De),j=Je.get(e,N.length),j.init(),N.push(j),this.info.render.frame++,ot.enabled===!0&&ot.isPresenting===!0){let e=I.xr.getDepthSensingMesh();e!==null&&yt(e,t,-1/0,I.sortObjects)}yt(e,t,0,I.sortObjects),j.finish(),L!==null&&L.updateLights(M.state.lightsArray),I.sortObjects===!0&&j.sort(ye,be),Me=ot.enabled===!1||ot.isPresenting===!1||ot.hasDepthSensing()===!1,Me&&Qe.addToRenderList(j,e),this.info.autoReset===!0&&this.info.reset(),Ee===!0&&Xe.beginShadows();let i=M.state.shadowsArray;if(Ze.render(i,e,t),Ee===!0&&Xe.endShadows(),(r&&F.hasRenderPass())===!1){let n=j.opaque,r=j.transmissive;if(M.setupLights(),t.isArrayCamera){let i=t.cameras;if(r.length>0)for(let t=0,a=i.length;t<a;t++){let a=i[t];xt(n,r,e,a)}Me&&Qe.render(e);for(let t=0,n=i.length;t<n;t++){let n=i[t];bt(j,e,n,n.viewport)}}else r.length>0&&xt(n,r,e,t),Me&&Qe.render(e),bt(j,e,t)}ue!==null&&le===0&&(Ve.updateMultisampleRenderTarget(ue),Ve.updateRenderTargetMipmap(ue)),r&&F.end(I),e.isScene===!0&&e.onAfterRender(I,e,t),rt.resetDefaultState(),de=-1,V=null,te.pop(),te.length>0?(M=te[te.length-1],Ve.setTextureUnits(M.state.textureUnits),Ee===!0&&Xe.setGlobalState(I.clippingPlanes,M.state.camera)):M=null,N.pop(),j=N.length>0?N[N.length-1]:null,L!==null&&L.renderEnd()};function yt(e,t,n,r){if(e.visible===!1)return;if(e.layers.test(t.layers)){if(e.isGroup)n=e.renderOrder;else if(e.isLOD)e.autoUpdate===!0&&e.update(t);else if(e.isLight)M.pushLight(e),e.castShadow&&M.pushShadow(e);else if(e.isSprite){let i=t.isArrayCamera?we:Ce;if(!e.frustumCulled||e.intersectsFrustum(i)){r&&Ae.setFromMatrixPosition(e.matrixWorld).applyMatrix4(Oe);let i=Ge.update(e),a=e.material;a.visible&&j.push(e,i,a,n,Ae.z,null,t)}}else if(e.isMesh||e.isLine||e.isPoints){let i=t.isArrayCamera?we:Ce;if(!e.frustumCulled||e.intersectsFrustum(i)){let i=Ge.update(e),a=e.material;if(r&&(e.boundingSphere===void 0?(i.boundingSphere===null&&i.computeBoundingSphere(),Ae.copy(i.boundingSphere.center)):(e.boundingSphere===null&&e.computeBoundingSphere(),Ae.copy(e.boundingSphere.center)),Ae.applyMatrix4(e.matrixWorld).applyMatrix4(Oe)),Array.isArray(a)){let r=i.groups;for(let o=0,s=r.length;o<s;o++){let s=r[o],c=a[s.materialIndex];c&&c.visible&&j.push(e,i,c,n,Ae.z,s,t)}}else a.visible&&j.push(e,i,a,n,Ae.z,null,t)}}}let i=e.children;for(let e=0,a=i.length;e<a;e++)yt(i[e],t,n,r)}function bt(e,t,n,r){let{opaque:i,transmissive:a,transparent:o}=e;M.setupLightsView(n),Ee===!0&&Xe.setGlobalState(I.clippingPlanes,n),r&&K.viewport(fe.copy(r)),i.length>0&&St(i,t,n),a.length>0&&St(a,t,n),o.length>0&&St(o,t,n),K.buffers.depth.setTest(!0),K.buffers.depth.setMask(!0),K.buffers.color.setMask(!0),K.setPolygonOffset(!1)}function xt(e,t,n,r){if((n.isScene===!0?n.overrideMaterial:null)!==null)return;if(M.state.transmissionRenderTarget[r.id]===void 0){let e=Ie.has(`EXT_color_buffer_half_float`)||Ie.has(`EXT_color_buffer_float`);M.state.transmissionRenderTarget[r.id]=new Le(1,1,{generateMipmaps:!0,type:e?d:s,minFilter:o,samples:Math.max(4,Re.samples),stencilBuffer:i,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:Te.workingColorSpace})}let a=M.state.transmissionRenderTarget[r.id],c=r.viewport||fe;a.setSize(c.z*I.transmissionResolutionScale,c.w*I.transmissionResolutionScale);let l=I.getRenderTarget(),u=I.getActiveCubeFace(),f=I.getActiveMipmapLevel();I.setRenderTarget(a),I.getClearColor(he),ge=I.getClearAlpha(),ge<1&&I.setClearColor(16777215,.5),I.clear(),Me&&Qe.render(n);let p=I.toneMapping;I.toneMapping=0;let m=r.viewport;if(r.viewport!==void 0&&(r.viewport=void 0),M.setupLightsView(r),Ee===!0&&Xe.setGlobalState(I.clippingPlanes,r),St(e,n,r),Ve.updateMultisampleRenderTarget(a),Ve.updateRenderTargetMipmap(a),Ie.has(`WEBGL_multisampled_render_to_texture`)===!1){let e=!1;for(let i=0,a=t.length;i<a;i++){let{object:a,geometry:o,material:s,group:c}=t[i];if(s.side===2&&a.layers.test(r.layers)){let t=s.side;s.side=1,s.needsUpdate=!0,Ct(a,n,r,o,s,c),s.side=t,s.needsUpdate=!0,e=!0}}e===!0&&(Ve.updateMultisampleRenderTarget(a),Ve.updateRenderTargetMipmap(a))}I.setRenderTarget(l,u,f),I.setClearColor(he,ge),m!==void 0&&(r.viewport=m),I.toneMapping=p}function St(e,t,n){let r=t.isScene===!0?t.overrideMaterial:null;for(let i=0,a=e.length;i<a;i++){let a=e[i],{object:o,geometry:s,group:c}=a,l=a.material;l.allowOverride===!0&&r!==null&&(l=r),o.layers.test(n.layers)&&Ct(o,t,n,s,l,c)}}function Ct(e,t,n,r,i,a){L!==null&&i.isNodeMaterial&&L.setObject(e,i),e.onBeforeRender(I,t,n,r,i,a),e.modelViewMatrix.multiplyMatrices(n.matrixWorldInverse,e.matrixWorld),e.normalMatrix.getNormalMatrix(e.modelViewMatrix),i.onBeforeRender(I,t,n,r,e,a),i.transparent===!0&&i.side===2&&i.forceSinglePass===!1?(i.side=1,i.needsUpdate=!0,I.renderBufferDirect(n,t,r,i,e,a),i.side=0,i.needsUpdate=!0,I.renderBufferDirect(n,t,r,i,e,a),i.side=2):I.renderBufferDirect(n,t,r,i,e,a),e.onAfterRender(I,t,n,r,i,a)}function wt(e){let t=0;for(let n of e)n.texture!==null&&t++;return t}function Tt(e,t,n){t.isScene!==!0&&(t=je);let r=q.get(e),i=M.state.lights,a=M.state.shadowsArray,o=i.state.version,s=Ke.getParameters(e,i.state,a,t,n,M.state.lightProbeGridArray),c=Ke.getProgramCacheKey(s),l=r.programs;r.environment=e.isMeshStandardMaterial||e.isMeshLambertMaterial||e.isMeshPhongMaterial?t.environment:null,r.fog=t.fog;let u=e.isMeshStandardMaterial||e.isMeshLambertMaterial&&!e.envMap||e.isMeshPhongMaterial&&!e.envMap;r.envMap=He.get(e.envMap||r.environment,u),r.envMapRotation=r.environment!==null&&e.envMap===null?t.environmentRotation:e.envMapRotation,l===void 0&&(e.addEventListener(`dispose`,ut),l=new Map,r.programs=l,r.programVariants=new Map);let d=l.get(c);if(d!==void 0){if(r.currentProgram===d&&r.lightsStateVersion===o)return Ot(e,s),d}else s.uniforms=Ke.getUniforms(e),L!==null&&e.isNodeMaterial&&L.build(e,n,s),e.onBeforeCompile(s,I),d=Ke.acquireProgram(s,c),l.set(c,d),r.uniforms=s.uniforms;let f=r.uniforms;return(!e.isShaderMaterial&&!e.isRawShaderMaterial||e.clipping===!0)&&(f.clippingPlanes=Xe.uniform),Ot(e,s),r.needsLights=jt(e),r.lightsStateVersion=o,r.needsLights&&(f.ambientLightColor.value=i.state.ambient,f.sunLights.value=i.state.sun,f.sunLightShadows.value=i.state.sunShadow,f.directionalLights.value=i.state.directional,f.directionalLightShadows.value=i.state.directionalShadow,f.spotLights.value=i.state.spot,f.spotLightShadows.value=i.state.spotShadow,f.rectAreaLights.value=i.state.rectArea,f.ltc_1.value=i.state.rectAreaLTC1,f.ltc_2.value=i.state.rectAreaLTC2,f.pointLights.value=i.state.point,f.pointLightShadows.value=i.state.pointShadow,f.hemisphereLights.value=i.state.hemi,f.sunShadowMatrix.value=i.state.sunShadowMatrix,f.sunShadowCascade.value=i.state.sunShadowCascade,f.directionalShadowMatrix.value=i.state.directionalShadowMatrix,f.spotLightMatrix.value=i.state.spotLightMatrix,f.spotLightMap.value=i.state.spotLightMap,f.pointShadowMatrix.value=i.state.pointShadowMatrix),r.numLightProbeGrids=wt(M.state.lightProbeGridArray),r.currentProgram=d,r.uniformsList=null,d}function Et(e,t,n,r,i){let a=q.get(e),o=a.currentProgram.id+`,`+r+`,`+i,s=a.programVariants.get(o);return s===void 0?(s=Tt(e,t,n),a.programVariants.set(o,s)):(a.currentProgram=s,a.uniformsList=null,a.outputColorSpace=r,a.toneMapping=i),s}function Dt(e){if(e.uniformsList===null){let t=e.currentProgram.getUniforms();e.uniformsList=kc.seqWithValue(t.seq,e.uniforms)}return e.uniformsList}function Ot(e,t){let n=q.get(e);n.outputColorSpace=t.outputColorSpace,n.batching=t.batching,n.batchingColor=t.batchingColor,n.instancing=t.instancing,n.instancingColor=t.instancingColor,n.instancingMorph=t.instancingMorph,n.skinning=t.skinning,n.morphTargets=t.morphTargets,n.morphNormals=t.morphNormals,n.morphColors=t.morphColors,n.morphTargetsCount=t.morphTargetsCount,n.numClippingPlanes=t.numClippingPlanes,n.numIntersection=t.numClipIntersection,n.vertexAlphas=t.vertexAlphas,n.vertexTangents=t.vertexTangents,n.toneMapping=t.toneMapping}function kt(e,t,n,r,i){t.isScene!==!0&&(t=je),Ve.resetTextureUnits();let a=t.fog,o=r.isMeshStandardMaterial||r.isMeshLambertMaterial||r.isMeshPhongMaterial?t.environment:null,s=ue===null?I.outputColorSpace:ue.isXRRenderTarget===!0?ue.texture.colorSpace:Te.workingColorSpace,c=r.isMeshStandardMaterial||r.isMeshLambertMaterial&&!r.envMap||r.isMeshPhongMaterial&&!r.envMap,l=He.get(r.envMap||o,c),u=r.vertexColors===!0&&!!n.attributes.color&&n.attributes.color.itemSize===4,d=!!n.attributes.tangent&&(!!r.normalMap||r.anisotropy>0),f=!!n.morphAttributes.position,p=!!n.morphAttributes.normal,m=!!n.morphAttributes.color,h=0;r.toneMapped&&(ue===null||ue.isXRRenderTarget===!0)&&(h=I.toneMapping);let g=n.morphAttributes.position||n.morphAttributes.normal||n.morphAttributes.color,_=g===void 0?0:g.length,v=q.get(r),y=M.state.lights;if(Ee===!0&&(De===!0||e!==V)){let t=e===V&&r.id===de;Xe.setState(r,e,t)}let b=!1,x=!1;r.version===v.__version?v.needsLights&&v.lightsStateVersion!==y.state.version||i.isBatchedMesh&&v.batching===!1||!i.isBatchedMesh&&v.batching===!0||i.isBatchedMesh&&v.batchingColor===!0&&i._colorsTexture===null||i.isBatchedMesh&&v.batchingColor===!1&&i._colorsTexture!==null||i.isInstancedMesh&&v.instancing===!1||!i.isInstancedMesh&&v.instancing===!0||i.isSkinnedMesh&&v.skinning===!1||!i.isSkinnedMesh&&v.skinning===!0||i.isInstancedMesh&&v.instancingColor===!0&&i.instanceColor===null||i.isInstancedMesh&&v.instancingColor===!1&&i.instanceColor!==null||i.isInstancedMesh&&v.instancingMorph===!0&&i.morphTexture===null||i.isInstancedMesh&&v.instancingMorph===!1&&i.morphTexture!==null?b=!0:v.envMap===l?r.fog===!0&&v.fog!==a||v.numClippingPlanes!==void 0&&(v.numClippingPlanes!==Xe.numPlanes||v.numIntersection!==Xe.numIntersection)?b=!0:v.vertexAlphas===u&&v.vertexTangents===d&&v.morphTargets===f&&v.morphNormals===p&&v.morphColors===m&&v.morphTargetsCount===_&&v.numLightProbeGrids===wt(M.state.lightProbeGridArray)?(v.outputColorSpace!==s||v.toneMapping!==h)&&(x=!0):b=!0:b=!0:(b=!0,v.__version=r.version);let S=v.currentProgram;(b===!0||x===!0)&&(S=x===!0?Et(r,t,i,s,h):Tt(r,t,i),L&&r.isNodeMaterial&&L.onUpdateProgram(r,S,v));let C=!1,w=!1,T=!1,E=S.getUniforms(),D=v.uniforms;if(K.useProgram(S.program)&&(C=!0,w=!0,T=!0),r.id!==de&&(de=r.id,w=!0),C||V!==e){K.buffers.depth.getReversed()&&e.reversedDepth!==!0&&(e._reversedDepth=!0,e.updateProjectionMatrix()),E.setValue(G,`projectionMatrix`,e.projectionMatrix),E.setValue(G,`viewMatrix`,e.matrixWorldInverse);let t=E.map.cameraPosition;t!==void 0&&t.setValue(G,ke.setFromMatrixPosition(e.matrixWorld)),Re.logarithmicDepthBuffer&&E.setValue(G,`logDepthBufFC`,2/(Math.log(e.far+1)/Math.LN2)),(r.isMeshPhongMaterial||r.isMeshToonMaterial||r.isMeshLambertMaterial||r.isMeshBasicMaterial||r.isMeshStandardMaterial||r.isShaderMaterial)&&E.setValue(G,`isOrthographic`,e.isOrthographicCamera===!0),V!==e&&(V=e,w=!0,T=!0)}if(v.needsLights&&(y.state.sunShadowMap.length>0&&E.setValue(G,`sunShadowMap`,y.state.sunShadowMap,Ve),y.state.directionalShadowMap.length>0&&E.setValue(G,`directionalShadowMap`,y.state.directionalShadowMap,Ve),y.state.spotShadowMap.length>0&&E.setValue(G,`spotShadowMap`,y.state.spotShadowMap,Ve),y.state.pointShadowMap.length>0&&E.setValue(G,`pointShadowMap`,y.state.pointShadowMap,Ve)),i.isSkinnedMesh){E.setOptional(G,i,`bindMatrix`),E.setOptional(G,i,`bindMatrixInverse`);let e=i.skeleton;e&&(e.boneTexture===null&&e.computeBoneTexture(),E.setValue(G,`boneTexture`,e.boneTexture,Ve))}i.isBatchedMesh&&(E.setOptional(G,i,`batchingTexture`),E.setValue(G,`batchingTexture`,i._matricesTexture,Ve),E.setOptional(G,i,`batchingIdTexture`),E.setValue(G,`batchingIdTexture`,i._indirectTexture,Ve),E.setOptional(G,i,`batchingColorTexture`),i._colorsTexture!==null&&E.setValue(G,`batchingColorTexture`,i._colorsTexture,Ve));let O=n.morphAttributes;if((O.position!==void 0||O.normal!==void 0||O.color!==void 0)&&$e.update(i,n,S),(w||v.receiveShadow!==i.receiveShadow)&&(v.receiveShadow=i.receiveShadow,E.setValue(G,`receiveShadow`,i.receiveShadow)),(r.isMeshStandardMaterial||r.isMeshLambertMaterial||r.isMeshPhongMaterial)&&r.envMap===null&&t.environment!==null&&(D.envMapIntensity.value=t.environmentIntensity),D.dfgLUT!==void 0&&(D.dfgLUT.value=Kl()),w){if(E.setValue(G,`toneMappingExposure`,I.toneMappingExposure),v.needsLights&&At(D,T),a&&r.fog===!0&&qe.refreshFogUniforms(D,a),qe.refreshMaterialUniforms(D,r,ve,H,M.state.transmissionRenderTarget[e.id]),v.needsLights&&v.numLightProbeGrids>0){let e=ee,t=0;for(let n of M.state.lightProbeGridArray)n.texture!==null&&(e.textures[t]=n.texture,e.min[t]=n.boundingBox.min,e.max[t]=n.boundingBox.max,e.resolution[t]=n.resolution,e.intensity[t]=n.intensity,t++);for(let n in e)e[n].length=t;D.probesSH.value=e.textures,D.probesMin.value=e.min,D.probesMax.value=e.max,D.probesResolution.value=e.resolution,D.probesIntensity.value=e.intensity}kc.upload(G,Dt(v),D,Ve)}if(r.isShaderMaterial&&r.uniformsNeedUpdate===!0&&(kc.upload(G,Dt(v),D,Ve),r.uniformsNeedUpdate=!1),r.isSpriteMaterial&&E.setValue(G,`center`,i.center),E.setValue(G,`modelViewMatrix`,i.modelViewMatrix),E.setValue(G,`normalMatrix`,i.normalMatrix),E.setValue(G,`modelMatrix`,i.matrixWorld),r.uniformsGroups!==void 0){let e=r.uniformsGroups;for(let t=0,n=e.length;t<n;t++){let n=e[t];it.update(n,S),it.bind(n,S)}}return S}function At(e,t){e.ambientLightColor.needsUpdate=t,e.sunLights.needsUpdate=t,e.sunLightShadows.needsUpdate=t,e.directionalLights.needsUpdate=t,e.directionalLightShadows.needsUpdate=t,e.pointLights.needsUpdate=t,e.pointLightShadows.needsUpdate=t,e.spotLights.needsUpdate=t,e.spotLightShadows.needsUpdate=t,e.rectAreaLights.needsUpdate=t,e.hemisphereLights.needsUpdate=t}function jt(e){return e.isMeshLambertMaterial||e.isMeshToonMaterial||e.isMeshPhongMaterial||e.isMeshStandardMaterial||e.isShadowMaterial||e.isShaderMaterial&&e.lights===!0}this.getActiveCubeFace=function(){return ce},this.getActiveMipmapLevel=function(){return le},this.getRenderTarget=function(){return ue},this.setRenderTargetTextures=function(e,t,n){let r=q.get(e);r.__autoAllocateDepthBuffer=e.resolveDepthBuffer===!1,r.__autoAllocateDepthBuffer===!1&&(r.__useRenderToTexture=!1),q.get(e.texture).__webglTexture=t,q.get(e.depthTexture).__webglTexture=r.__autoAllocateDepthBuffer?void 0:n,r.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(e,t){let n=q.get(e);n.__webglFramebuffer=t,n.__useDefaultFramebuffer=t===void 0},this.setRenderTarget=function(e,t=0,n=0){ue=e,ce=t,le=n;let r=null,i=!1,a=!1;if(e){let o=q.get(e);if(o.__useDefaultFramebuffer!==void 0){K.bindFramebuffer(G.FRAMEBUFFER,o.__webglFramebuffer),fe.copy(e.viewport),pe.copy(e.scissor),me=e.scissorTest,K.viewport(fe),K.scissor(pe),K.setScissorTest(me),de=-1;return}if(o.__webglFramebuffer===void 0)Ve.setupRenderTarget(e);else if(o.__hasExternalTextures)Ve.rebindTextures(e,q.get(e.texture).__webglTexture,q.get(e.depthTexture).__webglTexture);else if(e.depthBuffer){let t=e.depthTexture;if(o.__boundDepthTexture!==t){if(t!==null&&q.has(t)&&(e.width!==t.image.width||e.height!==t.image.height))throw Error(`THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.`);Ve.setupDepthRenderbuffer(e)}}let s=e.texture;(s.isData3DTexture||s.isDataArrayTexture||s.isCompressedArrayTexture)&&(a=!0);let c=q.get(e).__webglFramebuffer;e.isWebGLCubeRenderTarget?(r=Array.isArray(c[t])?c[t][n]:c[t],i=!0):r=e.samples>0&&Ve.useMultisampledRTT(e)===!1?q.get(e).__webglMultisampledFramebuffer:Array.isArray(c)?c[n]:c,fe.copy(e.viewport),pe.copy(e.scissor),me=e.scissorTest}else fe.copy(W).multiplyScalar(ve).round(),pe.copy(xe).multiplyScalar(ve).round(),me=Se;if(n!==0&&(r=B),K.bindFramebuffer(G.FRAMEBUFFER,r)&&K.drawBuffers(e,r),K.viewport(fe),K.scissor(pe),K.setScissorTest(me),i){let r=q.get(e.texture);G.framebufferTexture2D(G.FRAMEBUFFER,G.COLOR_ATTACHMENT0,G.TEXTURE_CUBE_MAP_POSITIVE_X+t,r.__webglTexture,n)}else if(a){let r=t;for(let t=0;t<e.textures.length;t++){let i=q.get(e.textures[t]);G.framebufferTextureLayer(G.FRAMEBUFFER,G.COLOR_ATTACHMENT0+t,i.__webglTexture,n,r)}}else if(e!==null&&n!==0){let t=q.get(e.texture);G.framebufferTexture2D(G.FRAMEBUFFER,G.COLOR_ATTACHMENT0,G.TEXTURE_2D,t.__webglTexture,n)}de=-1};function Mt(e){let t=q.get(e);return(t.__readFormat!==e.format||t.__readType!==e.type)&&(t.__readFormat=e.format,t.__readType=e.type,t.__formatReadable=Re.textureFormatReadable(e.format),t.__typeReadable=Re.textureTypeReadable(e.type)),t}this.readRenderTargetPixels=function(e,t,n,r,i,a,o,s=0){if(!(e&&e.isWebGLRenderTarget)){z(`WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.`);return}let c=q.get(e).__webglFramebuffer;if(e.isWebGLCubeRenderTarget&&o!==void 0&&(c=c[o]),Array.isArray(c)&&(c=c[0]),c){let o=K.getBoundFramebuffer(G.READ_FRAMEBUFFER);K.bindFramebuffer(G.READ_FRAMEBUFFER,c);try{let o=e.textures[s],c=o.format,l=o.type;e.textures.length>1&&G.readBuffer(G.COLOR_ATTACHMENT0+s);let u=Mt(o);if(u.__formatReadable===!1){z(`WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.`);return}if(u.__typeReadable===!1){z(`WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.`);return}t>=0&&t<=e.width-r&&n>=0&&n<=e.height-i&&G.readPixels(t,n,r,i,nt.convert(c),nt.convert(l),a)}finally{K.bindFramebuffer(G.READ_FRAMEBUFFER,o)}}},this.readRenderTargetPixelsAsync=async function(e,t,n,r,i,a,o,s=0){if(!(e&&e.isWebGLRenderTarget))throw Error(`THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.`);let c=q.get(e).__webglFramebuffer;if(e.isWebGLCubeRenderTarget&&o!==void 0&&(c=c[o]),Array.isArray(c)&&(c=c[0]),c){if(t>=0&&t<=e.width-r&&n>=0&&n<=e.height-i){let o=K.getBoundFramebuffer(G.READ_FRAMEBUFFER);K.bindFramebuffer(G.READ_FRAMEBUFFER,c);let l=e.textures[s],u=l.format,d=l.type;e.textures.length>1&&G.readBuffer(G.COLOR_ATTACHMENT0+s);let f=Mt(l);if(f.__formatReadable===!1)throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.`);if(f.__typeReadable===!1)throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.`);let p=G.createBuffer();G.bindBuffer(G.PIXEL_PACK_BUFFER,p),G.bufferData(G.PIXEL_PACK_BUFFER,a.byteLength,G.STREAM_READ),G.readPixels(t,n,r,i,nt.convert(u),nt.convert(d),0),G.bindBuffer(G.PIXEL_PACK_BUFFER,null),K.bindFramebuffer(G.READ_FRAMEBUFFER,o);let m=G.fenceSync(G.SYNC_GPU_COMMANDS_COMPLETE,0);return G.flush(),await ae(G,m,4),G.bindBuffer(G.PIXEL_PACK_BUFFER,p),G.getBufferSubData(G.PIXEL_PACK_BUFFER,0,a),G.bindBuffer(G.PIXEL_PACK_BUFFER,null),G.deleteBuffer(p),G.deleteSync(m),a}throw Error(`THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.`)}},this.copyFramebufferToTexture=function(e,t=null,n=0){let r=2**-n,i=Math.floor(e.image.width*r),a=Math.floor(e.image.height*r),o=t===null?0:t.x,s=t===null?0:t.y;Ve.setTexture2D(e,0),K.activeTexture(G.TEXTURE0),G.copyTexSubImage2D(G.TEXTURE_2D,n,0,0,o,s,i,a),K.unbindTexture()},this.copyTextureToTexture=function(e,t,n=null,r=null,i=0,a=0){let o,s,c,l,u,d,f,p,m,h=e.isCompressedTexture?e.mipmaps[a]:e.image;if(n!==null)o=n.max.x-n.min.x,s=n.max.y-n.min.y,c=n.isBox3?n.max.z-n.min.z:1,l=n.min.x,u=n.min.y,d=n.isBox3?n.min.z:0;else{let t=2**-i;o=Math.floor(e.width*t),s=Math.floor(e.height*t),c=e.isDataArrayTexture?h.depth:e.isData3DTexture?Math.floor(h.depth*t):1,l=0,u=0,d=0}r===null?(f=0,p=0,m=0):(f=r.x,p=r.y,m=r.z);let g=nt.convert(t.format),_=nt.convert(t.type),v;t.isData3DTexture?(Ve.setTexture3D(t,0),v=G.TEXTURE_3D):t.isDataArrayTexture||t.isCompressedArrayTexture?(Ve.setTexture2DArray(t,0),v=G.TEXTURE_2D_ARRAY):(Ve.setTexture2D(t,0),v=G.TEXTURE_2D),K.activeTexture(G.TEXTURE0),K.pixelStorei(G.UNPACK_FLIP_Y_WEBGL,t.flipY),K.pixelStorei(G.UNPACK_PREMULTIPLY_ALPHA_WEBGL,t.premultiplyAlpha),K.pixelStorei(G.UNPACK_ALIGNMENT,t.unpackAlignment);let y=K.getParameter(G.UNPACK_ROW_LENGTH),b=K.getParameter(G.UNPACK_IMAGE_HEIGHT),x=K.getParameter(G.UNPACK_SKIP_PIXELS),S=K.getParameter(G.UNPACK_SKIP_ROWS),C=K.getParameter(G.UNPACK_SKIP_IMAGES);K.pixelStorei(G.UNPACK_ROW_LENGTH,h.width),K.pixelStorei(G.UNPACK_IMAGE_HEIGHT,h.height),K.pixelStorei(G.UNPACK_SKIP_PIXELS,l),K.pixelStorei(G.UNPACK_SKIP_ROWS,u),K.pixelStorei(G.UNPACK_SKIP_IMAGES,d);let w=e.isDataArrayTexture||e.isData3DTexture,T=t.isDataArrayTexture||t.isData3DTexture;if(e.isDepthTexture){let n=q.get(e),r=q.get(t),h=q.get(n.__renderTarget),g=q.get(r.__renderTarget);K.bindFramebuffer(G.READ_FRAMEBUFFER,h.__webglFramebuffer),K.bindFramebuffer(G.DRAW_FRAMEBUFFER,g.__webglFramebuffer);for(let n=0;n<c;n++)w&&(G.framebufferTextureLayer(G.READ_FRAMEBUFFER,G.COLOR_ATTACHMENT0,q.get(e).__webglTexture,i,d+n),G.framebufferTextureLayer(G.DRAW_FRAMEBUFFER,G.COLOR_ATTACHMENT0,q.get(t).__webglTexture,a,m+n)),G.blitFramebuffer(l,u,l+o,u+s,f,p,f+o,p+s,G.DEPTH_BUFFER_BIT,G.NEAREST);K.bindFramebuffer(G.READ_FRAMEBUFFER,null),K.bindFramebuffer(G.DRAW_FRAMEBUFFER,null)}else if(i!==0||e.isRenderTargetTexture||q.has(e)){let n=q.get(e),r=q.get(t);K.bindFramebuffer(G.READ_FRAMEBUFFER,oe),K.bindFramebuffer(G.DRAW_FRAMEBUFFER,se);for(let e=0;e<c;e++)w?G.framebufferTextureLayer(G.READ_FRAMEBUFFER,G.COLOR_ATTACHMENT0,n.__webglTexture,i,d+e):G.framebufferTexture2D(G.READ_FRAMEBUFFER,G.COLOR_ATTACHMENT0,G.TEXTURE_2D,n.__webglTexture,i),T?G.framebufferTextureLayer(G.DRAW_FRAMEBUFFER,G.COLOR_ATTACHMENT0,r.__webglTexture,a,m+e):G.framebufferTexture2D(G.DRAW_FRAMEBUFFER,G.COLOR_ATTACHMENT0,G.TEXTURE_2D,r.__webglTexture,a),i===0?T?G.copyTexSubImage3D(v,a,f,p,m+e,l,u,o,s):G.copyTexSubImage2D(v,a,f,p,l,u,o,s):G.blitFramebuffer(l,u,l+o,u+s,f,p,f+o,p+s,G.COLOR_BUFFER_BIT,G.NEAREST);K.bindFramebuffer(G.READ_FRAMEBUFFER,null),K.bindFramebuffer(G.DRAW_FRAMEBUFFER,null)}else T?e.isDataTexture||e.isData3DTexture?G.texSubImage3D(v,a,f,p,m,o,s,c,g,_,h.data):t.isCompressedArrayTexture?G.compressedTexSubImage3D(v,a,f,p,m,h.width,h.height,c,g,h.data):G.texSubImage3D(v,a,f,p,m,o,s,c,g,_,h):e.isDataTexture?G.texSubImage2D(G.TEXTURE_2D,a,f,p,o,s,g,_,h.data):e.isCompressedTexture?G.compressedTexSubImage2D(G.TEXTURE_2D,a,f,p,h.width,h.height,g,h.data):G.texSubImage2D(G.TEXTURE_2D,a,f,p,o,s,g,_,h);K.pixelStorei(G.UNPACK_ROW_LENGTH,y),K.pixelStorei(G.UNPACK_IMAGE_HEIGHT,b),K.pixelStorei(G.UNPACK_SKIP_PIXELS,x),K.pixelStorei(G.UNPACK_SKIP_ROWS,S),K.pixelStorei(G.UNPACK_SKIP_IMAGES,C),a===0&&t.generateMipmaps===!0&&t.mipmapsAutoUpdate===!0&&G.generateMipmap(v),K.unbindTexture()},this.initRenderTarget=function(e){q.get(e).__webglFramebuffer===void 0&&Ve.setupRenderTarget(e)},this.initTexture=function(e){e.isCubeTexture?Ve.setTextureCube(e,0):e.isData3DTexture?Ve.setTexture3D(e,0):e.isDataArrayTexture||e.isCompressedArrayTexture?Ve.setTexture2DArray(e,0):Ve.setTexture2D(e,0),K.unbindTexture()},this.resetState=function(){ce=0,le=0,ue=null,K.reset(),rt.reset()},typeof __THREE_DEVTOOLS__<`u`&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent(`observe`,{detail:this}))}get coordinateSystem(){return P}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=Te._getDrawingBufferColorSpace(e),t.unpackColorSpace=Te._getUnpackColorSpace()}},Jl=class e extends Zn{constructor(t,n={}){super(t),this.isReflector=!0,this.type=`Reflector`,this.forceUpdate=!1,this._reflectionCameras=new WeakMap;let r=this,i=n.color===void 0?new J(8355711):new J(n.color),a=n.textureWidth||512,o=n.textureHeight||512,s=n.clipBias||0,c=n.shader||e.ReflectorShader,l=n.multisample===void 0?4:n.multisample,u=new Tn,f=new U,p=new U,m=new U,h=new ze,g=new U(0,0,-1),_=new Fe,v=new U,y=new U,b=new Fe,x=new ze,S=new Le(a,o,{samples:l,type:d}),C=new da({name:c.name===void 0?`unspecified`:c.name,uniforms:ca.clone(c.uniforms),fragmentShader:c.fragmentShader,vertexShader:c.vertexShader});C.uniforms.tDiffuse.value=S.texture,C.uniforms.color.value=i,C.uniforms.textureMatrix.value=x,this.material=C,this.onBeforeRender=function(e,t,n){let i=this.getReflectionCamera(n);if(p.setFromMatrixPosition(r.matrixWorld),m.setFromMatrixPosition(n.matrixWorld),h.extractRotation(r.matrixWorld),f.set(0,0,1),f.applyMatrix4(h),v.subVectors(p,m),v.dot(f)>0&&this.forceUpdate===!1)return;v.reflect(f).negate(),v.add(p),h.extractRotation(n.matrixWorld),g.set(0,0,-1),g.applyMatrix4(h),g.add(m),y.subVectors(p,g),y.reflect(f).negate(),y.add(p),i.position.copy(v),i.up.set(0,1,0),i.up.applyMatrix4(h),i.up.reflect(f),i.lookAt(y),i.far=n.far,i.updateMatrixWorld(),i.projectionMatrix.copy(n.projectionMatrix),i.projectionMatrix.elements[8]*=-1,i.projectionMatrix.elements[12]*=-1,x.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),x.multiply(i.projectionMatrix),x.multiply(i.matrixWorldInverse),x.multiply(r.matrixWorld),u.setFromNormalAndCoplanarPoint(f,p),u.applyMatrix4(i.matrixWorldInverse),_.set(u.normal.x,u.normal.y,u.normal.z,u.constant);let a=i.projectionMatrix;i.isOrthographicCamera?(b.x=(Math.sign(_.x)+a.elements[8])/a.elements[0],b.y=(Math.sign(_.y)+a.elements[9])/a.elements[5],b.z=-n.far,b.w=1):(b.x=(Math.sign(_.x)+a.elements[8])/a.elements[0],b.y=(Math.sign(_.y)+a.elements[9])/a.elements[5],b.z=-1,b.w=(1+a.elements[10])/a.elements[14]),_.multiplyScalar(2/_.dot(b)),a.elements[2]=_.x,a.elements[6]=_.y,i.isOrthographicCamera?(a.elements[10]=_.z-s,a.elements[14]=_.w-1):(a.elements[10]=_.z+1-s,a.elements[14]=_.w),r.visible=!1;let o=e.getRenderTarget(),c=e.xr.enabled,l=e.shadowMap.autoUpdate;e.xr.enabled=!1,e.shadowMap.autoUpdate=!1,e.setRenderTarget(S),e.state.buffers.depth.setMask(!0),e.autoClear===!1&&e.clear(),e.render(t,i),e.xr.enabled=c,e.shadowMap.autoUpdate=l,e.setRenderTarget(o);let d=n.viewport;d!==void 0&&e.state.viewport(d),r.visible=!0,this.forceUpdate=!1},this.getRenderTarget=function(){return S},this.dispose=()=>{super.dispose(),S.dispose(),r.material.dispose()},this.getReflectionCamera=function(e){let t=this._reflectionCameras.get(e);return t===void 0&&(t=e.clone(),this._reflectionCameras.set(e,t)),t}}};Jl.ReflectorShader={name:`ReflectorShader`,uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null}},vertexShader:`
		uniform mat4 textureMatrix;
		varying vec4 vUv;

		#include <common>
		#include <logdepthbuf_pars_vertex>

		void main() {

			vUv = textureMatrix * vec4( position, 1.0 );

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

			#include <logdepthbuf_vertex>

		}`,fragmentShader:`
		uniform vec3 color;
		uniform sampler2D tDiffuse;
		varying vec4 vUv;

		#include <logdepthbuf_pars_fragment>

		float blendOverlay( float base, float blend ) {

			return( base < 0.5 ? ( 2.0 * base * blend ) : ( 1.0 - 2.0 * ( 1.0 - base ) * ( 1.0 - blend ) ) );

		}

		vec3 blendOverlay( vec3 base, vec3 blend ) {

			return vec3( blendOverlay( base.r, blend.r ), blendOverlay( base.g, blend.g ), blendOverlay( base.b, blend.b ) );

		}

		void main() {

			#include <logdepthbuf_fragment>

			vec4 base = texture2DProj( tDiffuse, vUv );
			gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>

		}`};var Yl=new U;function Xl(e,t,n,r,i,a){let o=2*Math.PI*i/4,s=Math.max(a-2*i,0),c=Math.PI/4;Yl.copy(t),Yl[r]=0,Yl.normalize();let l=.5*o/(o+s),u=1-Yl.angleTo(e)/c;return Math.sign(Yl[n])===1?u*l:s/(o+s)+l+l*(1-u)}var Zl=class e extends Or{constructor(e=1,t=1,n=1,r=2,i=.1){let a=r*2+1;if(i=Math.min(e/2,t/2,n/2,i),super(1,1,1,a,a,a),this.type=`RoundedBoxGeometry`,this.parameters={width:e,height:t,depth:n,segments:r,radius:i},a===1)return;let o=this.toNonIndexed();this.index=null,this.attributes.position=o.attributes.position,this.attributes.normal=o.attributes.normal,this.attributes.uv=o.attributes.uv;let s=new U,c=new U,l=new U(e,t,n).divideScalar(2).subScalar(i),u=this.attributes.position.array,d=this.attributes.normal.array,f=this.attributes.uv.array,p=u.length/6,m=new U,h=.5/a;for(let r=0,a=0;r<u.length;r+=3,a+=2)switch(s.fromArray(u,r),c.copy(s),c.x-=Math.sign(c.x)*h,c.y-=Math.sign(c.y)*h,c.z-=Math.sign(c.z)*h,c.normalize(),u[r+0]=l.x*Math.sign(s.x)+c.x*i,u[r+1]=l.y*Math.sign(s.y)+c.y*i,u[r+2]=l.z*Math.sign(s.z)+c.z*i,d[r+0]=c.x,d[r+1]=c.y,d[r+2]=c.z,Math.floor(r/p)){case 0:m.set(1,0,0),f[a+0]=Xl(m,c,`z`,`y`,i,n),f[a+1]=1-Xl(m,c,`y`,`z`,i,t);break;case 1:m.set(-1,0,0),f[a+0]=1-Xl(m,c,`z`,`y`,i,n),f[a+1]=1-Xl(m,c,`y`,`z`,i,t);break;case 2:m.set(0,1,0),f[a+0]=1-Xl(m,c,`x`,`z`,i,e),f[a+1]=Xl(m,c,`z`,`x`,i,n);break;case 3:m.set(0,-1,0),f[a+0]=1-Xl(m,c,`x`,`z`,i,e),f[a+1]=1-Xl(m,c,`z`,`x`,i,n);break;case 4:m.set(0,0,1),f[a+0]=1-Xl(m,c,`x`,`y`,i,e),f[a+1]=1-Xl(m,c,`y`,`x`,i,t);break;case 5:m.set(0,0,-1),f[a+0]=Xl(m,c,`x`,`y`,i,e),f[a+1]=1-Xl(m,c,`y`,`x`,i,t)}}static fromJSON(t){return new e(t.width,t.height,t.depth,t.segments,t.radius)}},Ql=A,$l=class e extends Ba{constructor(e){super(e),this.defaultDPI=90,this.defaultUnit=`px`}load(e,t,n,r){let i=this,a=new Ua(i.manager);a.setPriority(i.priority),a.setCache(i.cache),a.setPath(i.path),a.setRequestHeader(i.requestHeader),a.setWithCredentials(i.withCredentials),a.load(e,function(n){try{t(i.parse(n))}catch(t){r?r(t):console.error(t),i.manager.itemError(e)}},n,r)}parse(e){let t=this;function n(e,t){if(e.nodeType!==1||(t=m(e,t),t.display===`none`))return;e.hasAttribute(`filter`)&&console.warn(`THREE.SVGLoader: Filters are not supported.`);let i=b(e),a=!1,o=null;switch(e.nodeName){case`path`:e.hasAttribute(`d`)&&(o=r(e));break;case`rect`:o=s(e);break;case`polygon`:o=c(e);break;case`polyline`:o=l(e);break;case`circle`:o=u(e);break;case`ellipse`:o=d(e);break;case`line`:o=f(e);break;case`defs`:case`clipPath`:case`mask`:case`pattern`:case`marker`:a=!0;break;case`use`:let i=(e.getAttributeNS(`http://www.w3.org/1999/xlink`,`href`)||e.getAttribute(`href`)||``).substring(1),p=e.viewportElement.getElementById(i);p?n(p,t):console.warn(`SVGLoader: 'use node' references non-existent node id: `+i)}if(o){eu.test(t.fill)&&(t.fill=t.color),eu.test(t.stroke)&&(t.stroke=t.color),t.fill!==void 0&&t.fill!==`none`&&!t.fill.startsWith(`url`)&&o.color.setStyle(t.fill,Ql),C(o,re),A.push(o);let n=Object.assign({},t);n.strokeWidth=t.strokeWidth*O(re),o.userData={node:e,style:n,transform:re.clone(),gradients:j}}let p=e.childNodes;for(let e=0;e<p.length;e++){let r=p[e];a||r.nodeName!==`symbol`&&n(r,t)}i&&(M.pop(),M.length>0?re.copy(M[M.length-1]):re.identity())}function r(e){let t=new Oo,n=new H,r=new H,i=new H,o=!1,s=e.getAttribute(`d`);if(s===``||s===`none`)return null;let c=s.match(/[a-df-z][^a-df-z]*/gi);for(let e=0,s=c.length;e<s;e++){let s=c[e],l=s.charAt(0),u=s.slice(1).trim();o===!0&&(l!==`M`&&l!==`m`&&l!==`Z`&&l!==`z`&&t.moveTo(i.x,i.y),o=!1);let d;switch(l){case`M`:d=g(u);for(let e=0,a=d.length;e<a;e+=2)n.x=d[e+0],n.y=d[e+1],r.x=n.x,r.y=n.y,e===0?t.moveTo(n.x,n.y):t.lineTo(n.x,n.y),e===0&&i.copy(n);break;case`H`:d=g(u);for(let e=0,i=d.length;e<i;e++)n.x=d[e],r.x=n.x,r.y=n.y,t.lineTo(n.x,n.y);break;case`V`:d=g(u);for(let e=0,i=d.length;e<i;e++)n.y=d[e],r.x=n.x,r.y=n.y,t.lineTo(n.x,n.y);break;case`L`:d=g(u);for(let e=0,i=d.length;e<i;e+=2)n.x=d[e+0],n.y=d[e+1],r.x=n.x,r.y=n.y,t.lineTo(n.x,n.y);break;case`C`:d=g(u);for(let e=0,i=d.length;e<i;e+=6)t.bezierCurveTo(d[e+0],d[e+1],d[e+2],d[e+3],d[e+4],d[e+5]),r.x=d[e+2],r.y=d[e+3],n.x=d[e+4],n.y=d[e+5];break;case`S`:d=g(u);for(let e=0,i=d.length;e<i;e+=4)t.bezierCurveTo(h(n.x,r.x),h(n.y,r.y),d[e+0],d[e+1],d[e+2],d[e+3]),r.x=d[e+0],r.y=d[e+1],n.x=d[e+2],n.y=d[e+3];break;case`Q`:d=g(u);for(let e=0,i=d.length;e<i;e+=4)t.quadraticCurveTo(d[e+0],d[e+1],d[e+2],d[e+3]),r.x=d[e+0],r.y=d[e+1],n.x=d[e+2],n.y=d[e+3];break;case`T`:d=g(u);for(let e=0,i=d.length;e<i;e+=2){let i=h(n.x,r.x),a=h(n.y,r.y);t.quadraticCurveTo(i,a,d[e+0],d[e+1]),r.x=i,r.y=a,n.x=d[e+0],n.y=d[e+1]}break;case`A`:d=g(u,[3,4],7);for(let e=0,i=d.length;e<i;e+=7){if(d[e+5]==n.x&&d[e+6]==n.y)continue;let i=n.clone();n.x=d[e+5],n.y=d[e+6],r.x=n.x,r.y=n.y,a(t,d[e],d[e+1],d[e+2],d[e+3],d[e+4],i,n)}break;case`m`:d=g(u);for(let e=0,a=d.length;e<a;e+=2)n.x+=d[e+0],n.y+=d[e+1],r.x=n.x,r.y=n.y,e===0?t.moveTo(n.x,n.y):t.lineTo(n.x,n.y),e===0&&i.copy(n);break;case`h`:d=g(u);for(let e=0,i=d.length;e<i;e++)n.x+=d[e],r.x=n.x,r.y=n.y,t.lineTo(n.x,n.y);break;case`v`:d=g(u);for(let e=0,i=d.length;e<i;e++)n.y+=d[e],r.x=n.x,r.y=n.y,t.lineTo(n.x,n.y);break;case`l`:d=g(u);for(let e=0,i=d.length;e<i;e+=2)n.x+=d[e+0],n.y+=d[e+1],r.x=n.x,r.y=n.y,t.lineTo(n.x,n.y);break;case`c`:d=g(u);for(let e=0,i=d.length;e<i;e+=6)t.bezierCurveTo(n.x+d[e+0],n.y+d[e+1],n.x+d[e+2],n.y+d[e+3],n.x+d[e+4],n.y+d[e+5]),r.x=n.x+d[e+2],r.y=n.y+d[e+3],n.x+=d[e+4],n.y+=d[e+5];break;case`s`:d=g(u);for(let e=0,i=d.length;e<i;e+=4)t.bezierCurveTo(h(n.x,r.x),h(n.y,r.y),n.x+d[e+0],n.y+d[e+1],n.x+d[e+2],n.y+d[e+3]),r.x=n.x+d[e+0],r.y=n.y+d[e+1],n.x+=d[e+2],n.y+=d[e+3];break;case`q`:d=g(u);for(let e=0,i=d.length;e<i;e+=4)t.quadraticCurveTo(n.x+d[e+0],n.y+d[e+1],n.x+d[e+2],n.y+d[e+3]),r.x=n.x+d[e+0],r.y=n.y+d[e+1],n.x+=d[e+2],n.y+=d[e+3];break;case`t`:d=g(u);for(let e=0,i=d.length;e<i;e+=2){let i=h(n.x,r.x),a=h(n.y,r.y);t.quadraticCurveTo(i,a,n.x+d[e+0],n.y+d[e+1]),r.x=i,r.y=a,n.x+=d[e+0],n.y+=d[e+1]}break;case`a`:d=g(u,[3,4],7);for(let e=0,i=d.length;e<i;e+=7){if(d[e+5]==0&&d[e+6]==0)continue;let i=n.clone();n.x+=d[e+5],n.y+=d[e+6],r.x=n.x,r.y=n.y,a(t,d[e],d[e+1],d[e+2],d[e+3],d[e+4],i,n)}break;case`Z`:case`z`:t.currentPath.autoClose=!0,t.currentPath.curves.length>0&&(n.copy(i),t.currentPath.currentPoint.copy(n),o=!0);break;default:console.warn(s)}}return t}function i(e){if(e.sheet&&e.sheet.cssRules&&e.sheet.cssRules.length)for(let t=0;t<e.sheet.cssRules.length;t++){let n=e.sheet.cssRules[t];if(n.type!==1)continue;let r=n.selectorText.split(/,/gm).filter(Boolean).map(e=>e.trim()),i={};for(let e=0;e<n.style.length;e++){let t=n.style[e];i[t]=n.style.getPropertyValue(t)}for(let e=0;e<r.length;e++)ee.set(r[e],Object.assign(ee.get(r[e])||{},i))}}function a(e,t,n,r,i,a,s,c){if(t==0||n==0){e.lineTo(c.x,c.y);return}r=r*Math.PI/180,t=Math.abs(t),n=Math.abs(n);let l=(s.x-c.x)/2,u=(s.y-c.y)/2,d=Math.cos(r)*l+Math.sin(r)*u,f=-Math.sin(r)*l+Math.cos(r)*u,p=t*t,m=n*n,h=d*d,g=f*f,_=h/p+g/m;if(_>1){let e=Math.sqrt(_);t=e*t,n=e*n,p=t*t,m=n*n}let v=p*g+m*h,y=(p*m-v)/v,b=Math.sqrt(Math.max(0,y));i===a&&(b=-b);let x=b*t*f/n,S=-b*n*d/t,C=Math.cos(r)*x-Math.sin(r)*S+(s.x+c.x)/2,w=Math.sin(r)*x+Math.cos(r)*S+(s.y+c.y)/2,T=o(1,0,(d-x)/t,(f-S)/n),E=o((d-x)/t,(f-S)/n,(-d-x)/t,(-f-S)/n)%(Math.PI*2);e.currentPath.absellipse(C,w,t,n,T,T+E,a===0,r)}function o(e,t,n,r){let i=e*n+t*r,a=Math.sqrt(e*e+t*t)*Math.sqrt(n*n+r*r),o=Math.acos(Math.max(-1,Math.min(1,i/a)));return e*r-t*n<0&&(o=-o),o}function s(e){let t=y(e.getAttribute(`x`)||0),n=y(e.getAttribute(`y`)||0),r=y(e.getAttribute(`width`)),i=y(e.getAttribute(`height`)),a=Math.min(y(e.getAttribute(`rx`)||e.getAttribute(`ry`)||0),r/2),o=Math.min(y(e.getAttribute(`ry`)||e.getAttribute(`rx`)||0),i/2);if(r<=0||i<=0)return null;let s=.448084975506,c=new Oo;return c.moveTo(t+a,n),c.lineTo(t+r-a,n),(a!==0||o!==0)&&c.bezierCurveTo(t+r-a*s,n,t+r,n+o*s,t+r,n+o),c.lineTo(t+r,n+i-o),(a!==0||o!==0)&&c.bezierCurveTo(t+r,n+i-o*s,t+r-a*s,n+i,t+r-a,n+i),c.lineTo(t+a,n+i),(a!==0||o!==0)&&c.bezierCurveTo(t+a*s,n+i,t,n+i-o*s,t,n+i-o),c.lineTo(t,n+o),(a!==0||o!==0)&&c.bezierCurveTo(t,n+o*s,t+a*s,n,t+a,n),c}function c(e){function t(e,t,n){let a=y(t),o=y(n);i===0?r.moveTo(a,o):r.lineTo(a,o),i++}let n=/([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)(?:\s*,\s*|\s+)([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)/g,r=new Oo,i=0;return e.getAttribute(`points`).replace(n,t),r.currentPath.autoClose=!0,r}function l(e){function t(e,t,n){let a=y(t),o=y(n);i===0?r.moveTo(a,o):r.lineTo(a,o),i++}let n=/([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)(?:\s*,\s*|\s+)([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)/g,r=new Oo,i=0;return e.getAttribute(`points`).replace(n,t),r.currentPath.autoClose=!1,r}function u(e){let t=y(e.getAttribute(`cx`)||0),n=y(e.getAttribute(`cy`)||0),r=y(e.getAttribute(`r`)||0);if(r===0)return null;let i=new ci;i.absarc(t,n,r,0,Math.PI*2);let a=new Oo;return a.subPaths.push(i),a}function d(e){let t=y(e.getAttribute(`cx`)||0),n=y(e.getAttribute(`cy`)||0),r=y(e.getAttribute(`rx`)||0),i=y(e.getAttribute(`ry`)||0);if(r===0||i===0)return null;let a=new ci;a.absellipse(t,n,r,i,0,Math.PI*2);let o=new Oo;return o.subPaths.push(a),o}function f(e){let t=y(e.getAttribute(`x1`)||0),n=y(e.getAttribute(`y1`)||0),r=y(e.getAttribute(`x2`)||0),i=y(e.getAttribute(`y2`)||0),a=new Oo;return a.moveTo(t,n),a.lineTo(r,i),a.currentPath.autoClose=!1,a}function p(e){let t=e.querySelectorAll(`linearGradient, radialGradient`),n=[`x1`,`y1`,`x2`,`y2`,`cx`,`cy`,`r`,`fx`,`fy`,`gradientUnits`,`gradientTransform`,`spreadMethod`],r=new Map;for(let e of t){let t=e.getAttribute(`id`);if(!t)continue;let i={type:e.nodeName===`radialGradient`?`radialGradient`:`linearGradient`,attrs:{},stops:null,href:null},a=e.getAttributeNS(`http://www.w3.org/1999/xlink`,`href`)||e.getAttribute(`href`)||``;a.startsWith(`#`)&&(i.href=a.substring(1));for(let t of n)e.hasAttribute(t)&&(i.attrs[t]=e.getAttribute(t));let o=e.querySelectorAll(`stop`);if(o.length>0){i.stops=[];for(let e of o){let t=e.getAttribute(`stop-color`);!t&&e.style&&(t=e.style[`stop-color`]),t||=`#000`;let n=e.getAttribute(`stop-opacity`);(n===null||n===``)&&e.style&&(n=e.style[`stop-opacity`]),n=n===null||n===``||n===void 0?1:Math.max(0,Math.min(1,parseFloat(n)));let r=e.getAttribute(`offset`)||`0`,a=Math.max(0,Math.min(1,parseFloat(r)/(r.trim().endsWith(`%`)?100:1)));i.stops.push({offset:a,color:t,opacity:n})}}r.set(t,i)}function i(e,t){let n=r.get(e);if(!n||t.has(e))return n;if(t.add(e),n.href&&r.has(n.href)){let e=i(n.href,t);if(e){n.stops||=e.stops;for(let t in e.attrs)t in n.attrs||(n.attrs[t]=e.attrs[t])}}return n}for(let e of r.keys())i(e,new Set);for(let[e,t]of r){let n=t.attrs,r=n.gradientUnits===`userSpaceOnUse`?`userSpaceOnUse`:`objectBoundingBox`,i={type:t.type,gradientUnits:r,spreadMethod:n.spreadMethod===`reflect`||n.spreadMethod===`repeat`?n.spreadMethod:`pad`,gradientTransform:null,stops:(t.stops||[]).slice().sort((e,t)=>e.offset-t.offset)};n.gradientTransform&&(i.gradientTransform=new W,S(n.gradientTransform,i.gradientTransform));function a(e){return typeof e==`string`?e.endsWith(`%`)?parseFloat(e)/100:y(e):0}if(t.type===`linearGradient`)i.x1=n.x1===void 0?0:a(n.x1),i.y1=n.y1===void 0?0:a(n.y1),i.x2=n.x2===void 0?+(r===`objectBoundingBox`):a(n.x2),i.y2=n.y2===void 0?0:a(n.y2);else{let e=r===`objectBoundingBox`?.5:0,t=r===`objectBoundingBox`?.5:0;i.cx=n.cx===void 0?e:a(n.cx),i.cy=n.cy===void 0?e:a(n.cy),i.r=n.r===void 0?t:a(n.r),i.fx=n.fx===void 0?i.cx:a(n.fx),i.fy=n.fy===void 0?i.cy:a(n.fy)}j[e]=i}}function m(e,t){t=Object.assign({},t);let n={};if(e.hasAttribute(`class`)){let t=e.getAttribute(`class`).split(/\s/).filter(Boolean).map(e=>e.trim());for(let e=0;e<t.length;e++)n=Object.assign(n,ee.get(`.`+t[e]))}e.hasAttribute(`id`)&&(n=Object.assign(n,ee.get(`#`+e.getAttribute(`id`))));function r(r,i,a){a===void 0&&(a=function(e){return e}),e.hasAttribute(r)&&(t[i]=a(e.getAttribute(r))),n[r]&&(t[i]=a(n[r])),e.style&&e.style[r]!==``&&(t[i]=a(e.style[r]))}function i(e){return Math.max(0,Math.min(1,y(e)))}function a(e){return Math.max(0,y(e))}return r(`color`,`color`),r(`fill`,`fill`),r(`fill-opacity`,`fillOpacity`,i),r(`fill-rule`,`fillRule`),r(`opacity`,`opacity`,i),r(`stroke`,`stroke`),r(`stroke-opacity`,`strokeOpacity`,i),r(`stroke-width`,`strokeWidth`,a),r(`stroke-linejoin`,`strokeLineJoin`),r(`stroke-linecap`,`strokeLineCap`),r(`stroke-miterlimit`,`strokeMiterLimit`,a),r(`visibility`,`visibility`),r(`display`,`display`),t}function h(e,t){return e-(t-e)}function g(e,t,n){if(typeof e!=`string`)throw TypeError(`Invalid input: `+typeof e);let r={SEPARATOR:/[ \t\r\n\,.\-+]/,WHITESPACE:/[ \t\r\n]/,DIGIT:/[\d]/,SIGN:/[-+]/,POINT:/\./,COMMA:/,/,EXP:/e/i,FLAGS:/[01]/},i=0,a=!0,o=``,s=``,c=[];function l(e,t,n){let r=SyntaxError(`Unexpected character "`+e+`" at index `+t+`.`);throw r.partial=n,r}function u(){o!==``&&(s===``?c.push(Number(o)):c.push(Number(o)*10**Number(s))),o=``,s=``}let d,f=e.length;for(let p=0;p<f;p++)if(d=e[p],Array.isArray(t)&&t.includes(c.length%n)&&r.FLAGS.test(d))i=1,o=d,u();else{if(i===0){if(r.WHITESPACE.test(d))continue;if(r.DIGIT.test(d)||r.SIGN.test(d)){i=1,o=d;continue}if(r.POINT.test(d)){i=2,o=d;continue}r.COMMA.test(d)&&(a&&l(d,p,c),a=!0)}if(i===1){if(r.DIGIT.test(d)){o+=d;continue}if(r.POINT.test(d)){o+=d,i=2;continue}if(r.EXP.test(d)){i=3;continue}r.SIGN.test(d)&&o.length===1&&r.SIGN.test(o[0])&&l(d,p,c)}if(i===2){if(r.DIGIT.test(d)){o+=d;continue}if(r.EXP.test(d)){i=3;continue}r.POINT.test(d)&&o[o.length-1]===`.`&&l(d,p,c)}if(i===3){if(r.DIGIT.test(d)){s+=d;continue}if(r.SIGN.test(d)){if(s===``){s+=d;continue}s.length===1&&r.SIGN.test(s)&&l(d,p,c)}}r.WHITESPACE.test(d)?(u(),i=0,a=!1):r.COMMA.test(d)?(u(),i=0,a=!0):r.SIGN.test(d)?(u(),i=1,o=d):r.POINT.test(d)?(u(),i=2,o=d):l(d,p,c)}return u(),c}let _=[`mm`,`cm`,`in`,`pt`,`pc`,`px`],v={mm:{mm:1,cm:.1,in:1/25.4,pt:72/25.4,pc:6/25.4,px:-1},cm:{mm:10,cm:1,in:1/2.54,pt:72/2.54,pc:6/2.54,px:-1},in:{mm:25.4,cm:2.54,in:1,pt:72,pc:6,px:-1},pt:{mm:25.4/72,cm:2.54/72,in:1/72,pt:1,pc:6/72,px:-1},pc:{mm:25.4/6,cm:2.54/6,in:1/6,pt:12,pc:1,px:-1},px:{px:1}};function y(e){let n=`px`;if(typeof e==`string`||e instanceof String)for(let t=0,r=_.length;t<r;t++){let r=_[t];if(e.endsWith(r)){n=r,e=e.substring(0,e.length-r.length);break}}let r;return n===`px`&&t.defaultUnit!==`px`?r=v.in[t.defaultUnit]/t.defaultDPI:(r=v[n][t.defaultUnit],r<0&&(r=v[n].in*t.defaultDPI)),r*parseFloat(e)}function b(e){if(!(e.hasAttribute(`transform`)||e.nodeName===`use`&&(e.hasAttribute(`x`)||e.hasAttribute(`y`))))return null;let t=x(e);return M.length>0&&t.premultiply(M[M.length-1]),re.copy(t),M.push(t),t}function x(e){let t=new W;if(e.nodeName===`use`&&(e.hasAttribute(`x`)||e.hasAttribute(`y`))){let n=y(e.getAttribute(`x`)||0),r=y(e.getAttribute(`y`)||0);t.makeTranslation(n,r)}return e.hasAttribute(`transform`)&&S(e.getAttribute(`transform`),t),t}function S(e,t){let n=N,r=e.split(`)`);for(let e=r.length-1;e>=0;e--){let i=r[e].trim();if(i===``)continue;let a=i.indexOf(`(`),o=i.length;if(a>0&&a<o){let r=i.slice(+(e>0&&i[0]===`,`),a).trim(),o=g(i.slice(a+1));switch(n.identity(),r){case`translate`:if(o.length>=1){let e=o[0],t=0;o.length>=2&&(t=o[1]),n.makeTranslation(e,t)}break;case`rotate`:if(o.length>=1){let e=0,t=0,r=0;e=o[0]*Math.PI/180,o.length>=3&&(t=o[1],r=o[2]),P.makeTranslation(-t,-r),te.makeRotation(e),F.multiplyMatrices(te,P),P.makeTranslation(t,r),n.multiplyMatrices(P,F)}break;case`scale`:if(o.length>=1){let e=o[0],t=e;o.length>=2&&(t=o[1]),n.makeScale(e,t)}break;case`skewX`:o.length===1&&n.set(1,Math.tan(o[0]*Math.PI/180),0,0,1,0,0,0,1);break;case`skewY`:o.length===1&&n.set(1,0,0,Math.tan(o[0]*Math.PI/180),1,0,0,0,1);break;case`matrix`:o.length===6&&n.set(o[0],o[2],o[4],o[1],o[3],o[5],0,0,1)}t.premultiply(n)}}return t}function C(e,t){function n(e){ne.set(e.x,e.y,1).applyMatrix3(t),e.set(ne.x,ne.y)}function r(e){let n=e.xRadius,r=e.yRadius,i=Math.cos(e.aRotation),a=Math.sin(e.aRotation),o=new U(n*i,n*a,0),s=new U(-r*a,r*i,0),c=o.applyMatrix3(t),l=s.applyMatrix3(t),u=N.set(c.x,l.x,0,c.y,l.y,0,0,0,1),d=P.copy(u).invert(),f=te.copy(d).transpose().multiply(d).elements,p=k(f[0],f[1],f[4]),m=Math.sqrt(p.rt1),h=Math.sqrt(p.rt2);if(e.xRadius=1/m,e.yRadius=1/h,e.aRotation=Math.atan2(p.sn,p.cs),!((e.aEndAngle-e.aStartAngle)%(2*Math.PI)<2**-52)){let n=P.set(m,0,0,0,h,0,0,0,1),r=te.set(p.cs,p.sn,0,-p.sn,p.cs,0,0,0,1),i=n.multiply(r).multiply(u),a=e=>{let{x:t,y:n}=new U(Math.cos(e),Math.sin(e),0).applyMatrix3(i);return Math.atan2(n,t)};e.aStartAngle=a(e.aStartAngle),e.aEndAngle=a(e.aEndAngle),w(t)&&(e.aClockwise=!e.aClockwise)}}function i(e){let n=E(t),r=D(t);e.xRadius*=n,e.yRadius*=r;let i=n>2**-52?Math.atan2(t.elements[1],t.elements[0]):Math.atan2(-t.elements[3],t.elements[4]);e.aRotation+=i,w(t)&&(e.aStartAngle*=-1,e.aEndAngle*=-1,e.aClockwise=!e.aClockwise)}let a=e.subPaths;for(let e=0,o=a.length;e<o;e++){let o=a[e].curves;for(let e=0;e<o.length;e++){let a=o[e];a.isLineCurve?(n(a.v1),n(a.v2)):a.isCubicBezierCurve?(n(a.v0),n(a.v1),n(a.v2),n(a.v3)):a.isQuadraticBezierCurve?(n(a.v0),n(a.v1),n(a.v2)):a.isEllipseCurve&&(I.set(a.aX,a.aY),n(I),a.aX=I.x,a.aY=I.y,T(t)?r(a):i(a))}}}function w(e){let t=e.elements;return t[0]*t[4]-t[1]*t[3]<0}function T(e){let t=e.elements,n=t[0]*t[3]+t[1]*t[4];if(n===0)return!1;let r=E(e),i=D(e);return Math.abs(n/(r*i))>2**-52}function E(e){let t=e.elements;return Math.sqrt(t[0]*t[0]+t[1]*t[1])}function D(e){let t=e.elements;return Math.sqrt(t[3]*t[3]+t[4]*t[4])}function O(e){let t=e.elements,n=t[0]*t[4]-t[1]*t[3];return Math.sqrt(Math.abs(n))}function k(e,t,n){let r,i,a,o,s,c=e+n,l=e-n,u=Math.sqrt(l*l+4*t*t);return c>0?(r=.5*(c+u),s=1/r,i=e*s*n-t*s*t):c<0?i=.5*(c-u):(r=.5*u,i=-.5*u),a=l>0?l+u:l-u,Math.abs(a)>2*Math.abs(t)?(s=-2*t/a,o=1/Math.sqrt(1+s*s),a=s*o):Math.abs(t)===0?(a=1,o=0):(s=-.5*a/t,a=1/Math.sqrt(1+s*s),o=s*a),l>0&&(s=a,a=-o,o=s),{rt1:r,rt2:i,cs:a,sn:o}}let A=[],ee=new Map,j=Object.create(null),M=[],N=new W,P=new W,te=new W,F=new W,I=new H,ne=new U,re=new W,ie=new DOMParser().parseFromString(e,`image/svg+xml`);return p(ie),ie.querySelectorAll(`style`).forEach(i),n(ie.documentElement,{color:`#000`,fill:`#000`,fillOpacity:1,strokeOpacity:1,strokeWidth:1,strokeLineJoin:`miter`,strokeLineCap:`butt`,strokeMiterLimit:4}),{paths:A,gradients:j,xml:ie.documentElement}}static createFillMaterial(e){let t=e.userData.style;if(t.fill===void 0||t.fill===`none`)return null;let n=e.color,r=null,i=tu.exec(t.fill);i&&(r=nu(e.userData.gradients&&e.userData.gradients[i[1]],e));let a=new Nn({opacity:t.fillOpacity*(t.opacity||1),transparent:!0,side:2,depthWrite:!1});return r===null?a.color=n:a.map=r,a}static createStrokeMaterial(e){let t=e.userData.style;return t.stroke===void 0||t.stroke===`none`?null:(tu.test(t.stroke)&&console.warn(`THREE.SVGLoader: Gradient strokes are not supported.`),new Nn({color:new J().setStyle(t.stroke,Ql),opacity:t.strokeOpacity*(t.opacity||1),transparent:!0,side:2,depthWrite:!1}))}static createShapes(e){return console.warn(`SVGLoader: createShapes() is deprecated. Use shapePath.toShapes() instead.`),e.toShapes()}static getStrokeStyle(e,t,n,r,i){return e=e===void 0?1:e,t=t===void 0?`#000`:t,n=n===void 0?`miter`:n,r=r===void 0?`butt`:r,i=i===void 0?4:i,{strokeColor:t,strokeWidth:e,strokeLineJoin:n,strokeLineCap:r,strokeMiterLimit:i}}static pointsToStroke(t,n,r,i){let a=[],o=[],s=[];if(e.pointsToStrokeWithBuffers(t,n,r,i,a,o,s)===0)return null;let c=new xn;return c.setAttribute(`position`,new sn(a,3)),c.setAttribute(`normal`,new sn(o,3)),c.setAttribute(`uv`,new sn(s,2)),c}static pointsToStrokeWithBuffers(e,t,n,r,i,a,o,s){let c=new H,l=new H,u=new H,d=new H,f=new H,p=new H,m=new H,h=new H,g=new H,_=new H,v=new H,y=new H,b=new H,x=new H,S=new H,C=new H,w=new H;n=n===void 0?12:n,r=r===void 0?.001:r,s=s===void 0?0:s,e=se(e),(e.length===1||e.length===2&&e[0].distanceTo(e[1])<r)&&(t.strokeLineCap===`round`||t.strokeLineCap===`square`)&&(e=[e[0],new H(e[0].x+r,e[0].y)]);let T=e.length;if(T<2)return 0;let E=e[0].equals(e[T-1]),D,O=e[0],k,A=t.strokeWidth/2,ee=1/(T-1),j=0,M,N,P,te,F=!1,I=0,ne=s*3,re=s*2;ie(e[0],e[1],c).multiplyScalar(A),h.copy(e[0]).sub(c),g.copy(e[0]).add(c),_.copy(h),v.copy(g);for(let n=1;n<T;n++){D=e[n],k=n===T-1?E?e[1]:void 0:e[n+1];let r=c;if(ie(O,D,r),u.copy(r).multiplyScalar(A),y.copy(D).sub(u),b.copy(D).add(u),M=j+ee,N=!1,k!==void 0){ie(D,k,l),u.copy(l).multiplyScalar(A),x.copy(D).sub(u),S.copy(D).add(u),P=!0,u.subVectors(k,O),r.dot(u)<0&&(P=!1),n===1&&(F=P),u.subVectors(k,D),u.normalize();let e=Math.abs(r.dot(u));if(e>2**-52){let n=A/e;u.multiplyScalar(-n),d.subVectors(D,O),f.copy(d).setLength(n).add(u),C.copy(f).negate();let r=f.length(),i=d.length();d.divideScalar(i),p.subVectors(k,D);let a=p.length();if(p.divideScalar(a),-d.dot(C)<i&&p.dot(C)<a&&(N=!0),w.copy(f).add(D),C.add(D),N){let e=P?g:h,t=(w.x-e.x)*(C.y-e.y)-(w.y-e.y)*(C.x-e.x);(P&&t<0||!P&&t>0)&&C.copy(e)}switch(te=!1,N?P?(S.copy(C),b.copy(C)):(x.copy(C),y.copy(C)):z(),t.strokeLineJoin){case`bevel`:B(P,N,M);break;case`round`:ae(P,N),P?R(D,y,x,M,0):R(D,S,b,M,1);break;default:let e=A*t.strokeMiterLimit/r;if(e<1){if(t.strokeLineJoin!==`miter-clip`){B(P,N,M);break}ae(P,N),P?(p.subVectors(w,y).multiplyScalar(e).add(y),m.subVectors(w,x).multiplyScalar(e).add(x),L(y,M,0),L(p,M,0),L(D,M,.5),L(D,M,.5),L(p,M,0),L(m,M,0),L(D,M,.5),L(m,M,0),L(x,M,0)):(p.subVectors(w,b).multiplyScalar(e).add(b),m.subVectors(w,S).multiplyScalar(e).add(S),L(b,M,1),L(D,M,.5),L(p,M,1),L(D,M,.5),L(m,M,1),L(p,M,1),L(D,M,.5),L(S,M,1),L(m,M,1))}else N?(P?(L(g,j,1),L(h,j,0),L(w,M,0),L(g,j,1),L(w,M,0),L(C,M,1)):(L(g,j,1),L(h,j,0),L(w,M,1),L(h,j,0),L(C,M,0),L(w,M,1)),P?x.copy(w):S.copy(w)):P?(L(y,M,0),L(w,M,0),L(D,M,.5),L(D,M,.5),L(w,M,0),L(x,M,0)):(L(b,M,1),L(D,M,.5),L(w,M,1),L(D,M,.5),L(S,M,1),L(w,M,1)),te=!0}}else z()}else z();!E&&n===T-1&&oe(e[0],_,v,P,!0,j),j=M,O=D,h.copy(x),g.copy(S)}if(!E)oe(D,y,b,P,!1,M);else if(N&&i){let e=w,t=C;F!==P&&(e=C,t=w),P?(te||F)&&(t.toArray(i,0),t.toArray(i,9),te&&e.toArray(i,3)):(te||!F)&&(t.toArray(i,3),t.toArray(i,9),te&&e.toArray(i,0))}if(i){let e=[new H,new H,new H],t=s*3;for(let n=t;n<ne;n+=9)e[0].set(i[n],i[n+1]),e[1].set(i[n+3],i[n+4]),e[2].set(i[n+6],i[n+7]),Wi.area(e)<0&&(i[n+3]=e[0].x,i[n+4]=e[0].y)}return I;function ie(e,t,n){return n.subVectors(t,e),n.set(-n.y,n.x).normalize()}function L(e,t,n){i&&(i[ne]=e.x,i[ne+1]=e.y,i[ne+2]=0,a&&(a[ne]=0,a[ne+1]=0,a[ne+2]=1),ne+=3,o&&(o[re]=t,o[re+1]=n,re+=2)),I+=3}function R(e,t,r,i,a){c.copy(t).sub(e).normalize(),l.copy(r).sub(e).normalize();let o=Math.PI,s=c.dot(l);Math.abs(s)<1&&(o=Math.abs(Math.acos(s))),o/=n,u.copy(t);for(let t=0,r=n-1;t<r;t++)d.copy(u).rotateAround(e,o),L(u,i,a),L(d,i,a),L(e,i,.5),u.copy(d);L(u,i,a),L(r,i,a),L(e,i,.5)}function z(){L(g,j,1),L(h,j,0),L(y,M,0),L(g,j,1),L(y,M,0),L(b,M,1)}function B(e,t,n){t?e?(L(g,j,1),L(h,j,0),L(y,M,0),L(g,j,1),L(y,M,0),L(C,M,1),L(y,n,0),L(x,n,0),L(C,n,.5)):(L(g,j,1),L(h,j,0),L(b,M,1),L(h,j,0),L(C,M,0),L(b,M,1),L(b,n,1),L(C,n,0),L(S,n,1)):e?(L(y,n,0),L(x,n,0),L(D,n,.5)):(L(b,n,1),L(D,n,.5),L(S,n,1))}function ae(e,t){t&&(e?(L(g,j,1),L(h,j,0),L(y,M,0),L(g,j,1),L(y,M,0),L(C,M,1),L(y,j,0),L(D,M,.5),L(C,M,1),L(D,M,.5),L(x,j,0),L(C,M,1)):(L(g,j,1),L(h,j,0),L(b,M,1),L(h,j,0),L(C,M,0),L(b,M,1),L(b,j,1),L(C,M,0),L(D,M,.5),L(D,M,.5),L(C,M,0),L(S,j,1)))}function oe(e,n,r,a,s,f){switch(t.strokeLineCap){case`round`:s?R(e,r,n,f,.5):R(e,n,r,f,.5);break;case`square`:if(s)c.subVectors(n,e),l.set(c.y,-c.x),u.addVectors(c,l).add(e),d.subVectors(l,c).add(e),a?(u.toArray(i,3),d.toArray(i,0),d.toArray(i,9)):(u.toArray(i,3),o[7]===1?d.toArray(i,9):u.toArray(i,9),d.toArray(i,0));else{c.subVectors(r,e),l.set(c.y,-c.x),u.addVectors(c,l).add(e),d.subVectors(l,c).add(e);let t=i.length;a?(u.toArray(i,t-3),d.toArray(i,t-6),d.toArray(i,t-12)):(d.toArray(i,t-6),u.toArray(i,t-3),d.toArray(i,t-12))}}}function se(e){let t=!1;for(let n=1,i=e.length-1;n<i;n++)if(e[n].distanceTo(e[n+1])<r){t=!0;break}if(!t)return e;let n=[];n.push(e[0]);for(let t=1,i=e.length-1;t<i;t++)e[t].distanceTo(e[t+1])>=r&&n.push(e[t]);return n.push(e[e.length-1]),n}}},eu=/^\s*currentcolor\s*$/i,tu=/^\s*url\(\s*(?:["']\s*)?#([^)'"\s]+)(?:\s*["'])?\s*\)\s*$/;function nu(r,i,o=256){if(!r||!Array.isArray(r.stops)||r.stops.length===0)return null;let s=i.userData.transform,c=r.gradientUnits===`objectBoundingBox`,l=null;if(c&&(l=ru(i,s),l===null))return null;function u(e,t,n){n.set(e,t,1),r.gradientTransform&&n.applyMatrix3(r.gradientTransform),c&&n.set(l.minX+n.x*l.width,l.minY+n.y*l.height,1),s&&n.applyMatrix3(s)}let d=document.createElement(`canvas`),f;if(r.type===`linearGradient`){d.width=o,d.height=1;let e=d.getContext(`2d`),t=e.createLinearGradient(0,0,o,0);iu(t,r.stops),e.fillStyle=t,e.fillRect(0,0,o,1);let n=new U,i=new U;u(r.x1,r.y1,n),u(r.x2,r.y2,i);let a=i.x-n.x,s=i.y-n.y,c=a*a+s*s||1e-20,l=a/c,p=s/c,m=-(l*n.x+p*n.y);f=new W().set(l,p,m,0,0,.5,0,0,1)}else{let{cx:e,cy:t,fx:n,fy:i,r:a}=r;if(a<=0)return null;d.width=o,d.height=o;let u=d.getContext(`2d`),p=e-a,m=t-a,h=2*a,g=o/h;u.setTransform(g,0,0,g,-p*g,-m*g);let _=u.createRadialGradient(n,i,0,e,t,a);iu(_,r.stops),u.fillStyle=_,u.fillRect(p,m,h,h);let v=s?s.clone():new W;if(c&&v.multiply(new W().set(l.width,0,l.minX,0,l.height,l.minY,0,0,1)),r.gradientTransform&&v.multiply(r.gradientTransform),v.determinant()===0)return null;f=new W().set(1/h,0,-p/h,0,1/h,-m/h,0,0,1).multiply(v.invert())}let p=new wr(d);p.colorSpace=Ql,p.flipY=!1,p.matrixAutoUpdate=!1,p.matrix=f;let m=r.spreadMethod===`reflect`?n:r.spreadMethod===`repeat`?e:t;return p.wrapS=m,p.wrapT=m,r.type!==`linearGradient`&&(p.generateMipmaps=!1,p.minFilter=a),p}function ru(e,t){let n=t?t.clone().invert():null,r=new H,i=new Do;for(let t of e.subPaths)for(let e of t.getPoints())r.copy(e),n&&r.applyMatrix3(n),i.expandByPoint(r);return i.isEmpty()?null:{minX:i.min.x,minY:i.min.y,width:i.max.x-i.min.x,height:i.max.y-i.min.y}}function iu(e,t){let n=new J;for(let r of t){let t=r.color;if(r.opacity<1){n.setStyle(r.color,Ql);let e=/rgb\(([^)]+)\)/.exec(n.getStyle(Ql));e&&(t=`rgba(${e[1]},${r.opacity})`)}e.addColorStop(Math.max(0,Math.min(1,r.offset)),t)}}var au={name:`CopyShader`,uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform float opacity;

		uniform sampler2D tDiffuse;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );
			gl_FragColor = opacity * texel;


		}`},ou=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error(`THREE.Pass: .render() must be implemented in derived pass.`)}dispose(){}},su=new ro(-1,1,1,-1,0,1),cu=new class extends xn{constructor(){super(),this.setAttribute(`position`,new sn([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute(`uv`,new sn([0,2,0,0,2,0],2))}},lu=class{constructor(e){this._mesh=new Zn(cu,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,su)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}},uu=class extends ou{constructor(e,t=`tDiffuse`){super(),this.textureID=t,this.uniforms=null,this.material=null,e instanceof da?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=ca.clone(e.uniforms),this.material=new da({name:e.name===void 0?`unspecified`:e.name,defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this._fsQuad=new lu(this.material)}render(e,t,n){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=n.texture),this._fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this._fsQuad.render(e))}dispose(){this.material.dispose(),this._fsQuad.dispose()}},du=class extends ou{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,n){let r=e.getContext(),i=e.state;i.buffers.color.setMask(!1),i.buffers.depth.setMask(!1),i.buffers.color.setLocked(!0),i.buffers.depth.setLocked(!0);let a,o;this.inverse?(a=0,o=1):(a=1,o=0),i.buffers.stencil.setTest(!0),i.buffers.stencil.setOp(r.REPLACE,r.REPLACE,r.REPLACE),i.buffers.stencil.setFunc(r.ALWAYS,a,4294967295),i.buffers.stencil.setClear(o),i.buffers.stencil.setLocked(!0),e.setRenderTarget(n),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),i.buffers.color.setLocked(!1),i.buffers.depth.setLocked(!1),i.buffers.color.setMask(!0),i.buffers.depth.setMask(!0),i.buffers.stencil.setLocked(!1),i.buffers.stencil.setFunc(r.EQUAL,1,4294967295),i.buffers.stencil.setOp(r.KEEP,r.KEEP,r.KEEP),i.buffers.stencil.setLocked(!0)}},fu=class extends ou{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}},pu=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let n=e.getSize(new H);this._width=n.width,this._height=n.height,t=new Le(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:d}),t.texture.name=`EffectComposer.rt1`}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name=`EffectComposer.rt2`,this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new uu(au),this.copyPass.material.blending=0,this.timer=new uo}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){this.timer.update(),e===void 0&&(e=this.timer.getDelta());let t=this.renderer.getRenderTarget(),n=!1;for(let t=0,r=this.passes.length;t<r;t++){let r=this.passes[t];if(r.enabled!==!1){if(r.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(t),r.render(this.renderer,this.writeBuffer,this.readBuffer,e,n),r.needsSwap){if(n){let t=this.renderer.getContext(),n=this.renderer.state.buffers.stencil;n.setFunc(t.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),n.setFunc(t.EQUAL,1,4294967295)}this.swapBuffers()}du!==void 0&&(r instanceof du?n=!0:r instanceof fu&&(n=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new H);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let n=this._width*this._pixelRatio,r=this._height*this._pixelRatio;this.renderTarget1.setSize(n,r),this.renderTarget2.setSize(n,r);for(let e=0;e<this.passes.length;e++)this.passes[e].setSize(n,r)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}},mu={name:`OutputShader`,uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
		precision highp float;

		uniform mat4 modelViewMatrix;
		uniform mat4 projectionMatrix;

		attribute vec3 position;
		attribute vec2 uv;

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		precision highp float;

		uniform sampler2D tDiffuse;

		#include <tonemapping_pars_fragment>
		#include <colorspace_pars_fragment>

		varying vec2 vUv;

		void main() {

			gl_FragColor = texture2D( tDiffuse, vUv );

			// tone mapping

			#ifdef LINEAR_TONE_MAPPING

				gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );

			#elif defined( REINHARD_TONE_MAPPING )

				gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );

			#elif defined( CINEON_TONE_MAPPING )

				gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );

			#elif defined( ACES_FILMIC_TONE_MAPPING )

				gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );

			#elif defined( AGX_TONE_MAPPING )

				gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );

			#elif defined( NEUTRAL_TONE_MAPPING )

				gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );

			#elif defined( CUSTOM_TONE_MAPPING )

				gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );

			#endif

			// color space

			#ifdef SRGB_TRANSFER

				gl_FragColor = sRGBTransferOETF( gl_FragColor );

			#endif

		}`},hu=class extends ou{constructor(){super(),this.isOutputPass=!0,this.uniforms=ca.clone(mu.uniforms),this.material=new fa({name:mu.name,uniforms:this.uniforms,vertexShader:mu.vertexShader,fragmentShader:mu.fragmentShader}),this._fsQuad=new lu(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,n){this.uniforms.tDiffuse.value=n.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},Te.getTransfer(this._outputColorSpace)===`srgb`&&(this.material.defines.SRGB_TRANSFER=``),this._toneMapping===1?this.material.defines.LINEAR_TONE_MAPPING=``:this._toneMapping===2?this.material.defines.REINHARD_TONE_MAPPING=``:this._toneMapping===3?this.material.defines.CINEON_TONE_MAPPING=``:this._toneMapping===4?this.material.defines.ACES_FILMIC_TONE_MAPPING=``:this._toneMapping===6?this.material.defines.AGX_TONE_MAPPING=``:this._toneMapping===7?this.material.defines.NEUTRAL_TONE_MAPPING=``:this._toneMapping===5&&(this.material.defines.CUSTOM_TONE_MAPPING=``),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this._fsQuad.render(e))}dispose(){this.material.dispose(),this._fsQuad.dispose()}},gu=class extends ou{constructor(e,t,n=null,r=null,i=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=n,this.clearColor=r,this.clearAlpha=i,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this.isRenderPass=!0,this._oldClearColor=new J}render(e,t,n){let r=e.autoClear;e.autoClear=!1;let i,a;this.overrideMaterial!==null&&(a=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor,e.getClearAlpha())),this.clearAlpha!==null&&(i=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==1&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:n),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(i),this.overrideMaterial!==null&&(this.scene.overrideMaterial=a),e.autoClear=r}},_u={name:`LuminosityHighPassShader`,uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new J(0)},defaultOpacity:{value:0}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;
		uniform vec3 defaultColor;
		uniform float defaultOpacity;
		uniform float luminosityThreshold;
		uniform float smoothWidth;

		varying vec2 vUv;

		void main() {

			vec4 texel = clamp( texture2D( tDiffuse, vUv ), 0.0, 65504.0 ); // clamp to the half float range to prevent NaN, negative and infinite values from propagating

			float v = luminance( texel.xyz );

			vec4 outputColor = vec4( defaultColor.rgb, defaultOpacity );

			float alpha = smoothstep( luminosityThreshold, luminosityThreshold + smoothWidth, v );

			gl_FragColor = mix( outputColor, texel, alpha );

		}`},vu=class e extends ou{constructor(e,t=1,n,r){super(),this.strength=t,this.radius=n,this.threshold=r,this.resolution=e===void 0?new H(256,256):new H(e.x,e.y),this.clearColor=new J(0,0,0),this.needsSwap=!1,this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let i=Math.round(this.resolution.x/2),a=Math.round(this.resolution.y/2);this.renderTargetBright=new Le(i,a,{type:d,depthBuffer:!1}),this.renderTargetBright.texture.name=`UnrealBloomPass.bright`,this.renderTargetBright.texture.generateMipmaps=!1;for(let e=0;e<this.nMips;e++){let t=new Le(i,a,{type:d,depthBuffer:!1});t.texture.name=`UnrealBloomPass.h`+e,t.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(t);let n=new Le(i,a,{type:d,depthBuffer:!1});n.texture.name=`UnrealBloomPass.v`+e,n.texture.generateMipmaps=!1,this.renderTargetsVertical.push(n),i=Math.round(i/2),a=Math.round(a/2)}let o=_u;this.highPassUniforms=ca.clone(o.uniforms),this.highPassUniforms.luminosityThreshold.value=r,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new da({uniforms:this.highPassUniforms,vertexShader:o.vertexShader,fragmentShader:o.fragmentShader}),this.separableBlurMaterials=[];let s=[6,10,14,18,22];i=Math.round(this.resolution.x/2),a=Math.round(this.resolution.y/2);for(let e=0;e<this.nMips;e++)this.separableBlurMaterials.push(this._getSeparableBlurMaterial(s[e])),this.separableBlurMaterials[e].uniforms.invSize.value=new H(1/i,1/a),i=Math.round(i/2),a=Math.round(a/2);this.compositeMaterial=this._getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let c=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=c,this.bloomTintColors=[new U(1,1,1),new U(1,1,1),new U(1,1,1),new U(1,1,1),new U(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,this.copyUniforms=ca.clone(au.uniforms),this.blendMaterial=new da({uniforms:this.copyUniforms,vertexShader:au.vertexShader,fragmentShader:au.fragmentShader,premultipliedAlpha:!0,blending:2,depthTest:!1,depthWrite:!1,transparent:!0}),this._oldClearColor=new J,this._oldClearAlpha=1,this._basic=new Nn,this._fsQuad=new lu(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.materialHighPassFilter.dispose(),this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this._basic.dispose(),this._fsQuad.dispose()}setSize(e,t){let n=Math.round(e/2),r=Math.round(t/2);this.renderTargetBright.setSize(n,r);for(let e=0;e<this.nMips;e++)this.renderTargetsHorizontal[e].setSize(n,r),this.renderTargetsVertical[e].setSize(n,r),this.separableBlurMaterials[e].uniforms.invSize.value=new H(1/n,1/r),n=Math.round(n/2),r=Math.round(r/2)}render(t,n,r,i,a){t.getClearColor(this._oldClearColor),this._oldClearAlpha=t.getClearAlpha();let o=t.autoClear;t.autoClear=!1,t.setClearColor(this.clearColor,0),a&&t.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this._fsQuad.material=this._basic,this._basic.map=r.texture,t.setRenderTarget(null),t.clear(),this._fsQuad.render(t)),this.highPassUniforms.tDiffuse.value=r.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this._fsQuad.material=this.materialHighPassFilter,t.setRenderTarget(this.renderTargetBright),t.clear(),this._fsQuad.render(t);let s=this.renderTargetBright;for(let n=0;n<this.nMips;n++)this._fsQuad.material=this.separableBlurMaterials[n],this.separableBlurMaterials[n].uniforms.colorTexture.value=s.texture,this.separableBlurMaterials[n].uniforms.direction.value=e.BlurDirectionX,t.setRenderTarget(this.renderTargetsHorizontal[n]),t.clear(),this._fsQuad.render(t),this.separableBlurMaterials[n].uniforms.colorTexture.value=this.renderTargetsHorizontal[n].texture,this.separableBlurMaterials[n].uniforms.direction.value=e.BlurDirectionY,t.setRenderTarget(this.renderTargetsVertical[n]),t.clear(),this._fsQuad.render(t),s=this.renderTargetsVertical[n];this._fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,t.setRenderTarget(this.renderTargetsHorizontal[0]),t.clear(),this._fsQuad.render(t),this._fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,a&&t.state.buffers.stencil.setTest(!0),this.renderToScreen?(t.setRenderTarget(null),this._fsQuad.render(t)):(t.setRenderTarget(r),this._fsQuad.render(t)),t.setClearColor(this._oldClearColor,this._oldClearAlpha),t.autoClear=o}_getSeparableBlurMaterial(e){let t=[],n=e/3;for(let r=0;r<e;r++)t.push(.39894*Math.exp(-.5*r*r/(n*n))/n);let r=[],i=[];for(let n=1;n<e;n+=2){let a=t[n],o=n+1<e?t[n+1]:0,s=a+o;r.push((n*a+(n+1)*o)/s),i.push(s)}return new da({defines:{KERNEL_PAIRS:r.length},uniforms:{colorTexture:{value:null},invSize:{value:new H(.5,.5)},direction:{value:new H(.5,.5)},centerWeight:{value:t[0]},gaussianOffsets:{value:r},gaussianWeights:{value:i}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

				#include <common>

				varying vec2 vUv;

				uniform sampler2D colorTexture;
				uniform vec2 invSize;
				uniform vec2 direction;
				uniform float centerWeight;
				uniform float gaussianOffsets[KERNEL_PAIRS];
				uniform float gaussianWeights[KERNEL_PAIRS];

				void main() {

					vec3 diffuseSum = texture2D( colorTexture, vUv ).rgb * centerWeight;

					for ( int i = 0; i < KERNEL_PAIRS; i ++ ) {

						vec2 uvOffset = direction * invSize * gaussianOffsets[ i ];
						vec3 sample1 = texture2D( colorTexture, vUv + uvOffset ).rgb;
						vec3 sample2 = texture2D( colorTexture, vUv - uvOffset ).rgb;
						diffuseSum += ( sample1 + sample2 ) * gaussianWeights[ i ];

					}

					gl_FragColor = vec4( diffuseSum, 1.0 );

				}`})}_getCompositeMaterial(e){return new da({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

				varying vec2 vUv;

				uniform sampler2D blurTexture1;
				uniform sampler2D blurTexture2;
				uniform sampler2D blurTexture3;
				uniform sampler2D blurTexture4;
				uniform sampler2D blurTexture5;
				uniform float bloomStrength;
				uniform float bloomRadius;
				uniform float bloomFactors[NUM_MIPS];
				uniform vec3 bloomTintColors[NUM_MIPS];

				float lerpBloomFactor( const in float factor ) {

					float mirrorFactor = 1.2 - factor;
					return mix( factor, mirrorFactor, bloomRadius );

				}

				void main() {

					// 3.0 for backwards compatibility with previous alpha-based intensity
					vec3 bloom = 3.0 * bloomStrength * (
						lerpBloomFactor( bloomFactors[ 0 ] ) * bloomTintColors[ 0 ] * texture2D( blurTexture1, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 1 ] ) * bloomTintColors[ 1 ] * texture2D( blurTexture2, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 2 ] ) * bloomTintColors[ 2 ] * texture2D( blurTexture3, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 3 ] ) * bloomTintColors[ 3 ] * texture2D( blurTexture4, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 4 ] ) * bloomTintColors[ 4 ] * texture2D( blurTexture5, vUv ).rgb
					);

					float bloomAlpha = max( bloom.r, max( bloom.g, bloom.b ) );
					gl_FragColor = vec4( bloom, bloomAlpha );

				}`})}};vu.BlurDirectionX=new H(1,0),vu.BlurDirectionY=new H(0,1),new Int32Array(new Float64Array(1).buffer);function yu(e,t=Math.PI/3,n=1e-4){n=Math.max(n,2**-52);let r=e.index?e.toNonIndexed():e,i=r.attributes.position,a=i.count,o;if(i.isBufferAttribute===!0&&i.itemSize===3&&i.normalized===!1)o=i.array;else{o=new Float64Array(a*3);for(let e=0;e<a;e++)o[3*e+0]=i.getX(e),o[3*e+1]=i.getY(e),o[3*e+2]=i.getZ(e)}let s=Math.cos(t),c=(1+1e-10)/n,l=a/3,u=new Float64Array(l*3);for(let e=0;e<l;e++){let t=9*e,n=o[t+0],r=o[t+1],i=o[t+2],a=o[t+3],s=o[t+4],c=o[t+5],l=o[t+6],d=o[t+7],f=o[t+8],p=l-a,m=d-s,h=f-c,g=n-a,_=r-s,v=i-c,y=m*v-h*_,b=h*g-p*v,x=p*_-m*g,S=1/(Math.sqrt(y*y+b*b+x*x)||1);u[3*e+0]=y*S,u[3*e+1]=b*S,u[3*e+2]=x*S}let d=new Int32Array(a),f=new Float64Array(a*3),p=1;for(;p<a*2;)p<<=1;let m=p-1,h=new Int32Array(p),g=0;for(let e=0;e<a;e++){let t=3*e,n=Math.trunc(o[t+0]*c),r=Math.trunc(o[t+1]*c),i=Math.trunc(o[t+2]*c),a=(Math.imul(n,73856093)^Math.imul(r,19349663)^Math.imul(i,83492791))&m;for(;;){let t=h[a];if(t===0){let t=3*g;f[t+0]=n,f[t+1]=r,f[t+2]=i,h[a]=g+1,d[e]=g++;break}let o=3*(t-1);if(f[o+0]===n&&f[o+1]===r&&f[o+2]===i){d[e]=t-1;break}a=a+1&m}}let _=new Int32Array(g+1);for(let e=0;e<a;e++)_[d[e]+1]++;for(let e=0;e<g;e++)_[e+1]+=_[e];let v=new Int32Array(a),y=_.slice(0,g);for(let e=0;e<l;e++){let t=3*e;v[y[d[t+0]]++]=e,v[y[d[t+1]]++]=e,v[y[d[t+2]]++]=e}let b=new Float32Array(a*3);for(let e=0;e<l;e++){let t=3*e,n=u[t+0],r=u[t+1],i=u[t+2];for(let e=0;e<3;e++){let a=t+e,o=d[a],c=0,l=0,f=0;for(let e=_[o],t=_[o+1];e<t;e++){let t=3*v[e],a=u[t+0],o=u[t+1],d=u[t+2];n*a+r*o+i*d>s&&(c+=a,l+=o,f+=d)}let p=1/(Math.sqrt(c*c+l*l+f*f)||1);b[3*a+0]=c*p,b[3*a+1]=l*p,b[3*a+2]=f*p}}return r.setAttribute(`normal`,new rn(b,3,!1)),r}var bu={Fredoka:JSON.parse(`{"0":[0.565,"M286 -22Q216 -22 168 2Q119 27 89 67Q59 107 42 155Q26 203 20 252Q14 300 14 340Q14 376 20 423Q26 470 42 518Q57 567 87 608Q117 650 166 676Q214 701 284 701Q352 701 400 676Q447 651 476 610Q506 570 522 522Q539 473 545 425Q551 377 551 339Q551 299 544 250Q538 202 522 154Q505 106 476 66Q446 26 400 2Q353 -22 286 -22ZM282 162Q308 162 324 174Q340 187 349 207Q358 227 362 250Q366 274 367 296Q368 319 368 335V340Q368 398 358 438Q349 477 330 498Q312 518 283 518Q253 518 234 498Q215 478 206 438Q197 398 197 339Q197 282 206 242Q216 203 235 182Q254 162 282 162Z"],"1":[0.379,"M259 -11Q209 -11 189 9Q169 29 169 80V601Q169 651 189 671Q209 691 260 691Q310 691 330 670Q350 650 350 599V79Q350 29 330 9Q310 -11 259 -11ZM159 409Q125 379 98 380Q70 381 38 415Q5 450 7 481Q9 512 49 547L176 661Q209 691 238 688Q266 686 297 652Q329 618 326 588Q324 557 284 521Z"],"2":[0.566,"M105 -11Q68 -11 41 17Q14 45 14 82Q14 101 18 118Q23 135 31 150Q39 166 50 179Q76 212 114 239Q152 266 193 290Q234 314 270 338Q306 362 328 390Q351 418 351 452Q351 462 346 478Q342 493 326 506Q310 518 275 518Q254 518 239 512Q224 507 215 496Q206 486 202 470Q197 455 197 435Q197 414 193 394Q189 375 170 362Q151 350 105 350Q60 350 41 364Q22 377 18 398Q14 420 14 442Q14 488 32 534Q49 580 83 618Q117 655 165 678Q213 701 274 701Q347 701 406 666Q465 630 500 570Q535 511 535 437Q535 388 519 348Q503 308 478 276Q452 245 423 222Q394 200 367 186Q340 171 322 164Q304 157 300 157L310 173H468Q491 173 512 169Q533 165 546 146Q559 126 559 80Q559 36 546 16Q532 -3 510 -7Q489 -11 466 -11Z"],"3":[0.565,"M281 -21Q227 -21 179 -3Q131 15 94 46Q56 78 35 118Q14 159 14 203Q14 266 114 266Q142 266 156 261Q171 256 180 244Q189 231 198 208Q198 208 204 196Q211 183 229 170Q247 158 282 158Q309 158 328 165Q347 172 358 185Q368 198 368 215Q368 235 358 248Q348 261 331 267Q314 273 291 273Q269 273 248 276Q227 279 214 297Q200 315 200 360Q200 406 214 424Q227 441 248 444Q270 446 292 446Q312 446 326 448Q339 451 346 458Q353 465 353 478Q353 493 346 504Q338 514 324 520Q310 525 291 525Q267 525 253 519Q239 513 232 504Q224 494 219 485Q200 443 168 434Q137 426 93 450Q50 476 44 505Q38 534 58 574Q58 573 64 586Q69 598 84 617Q99 636 124 656Q149 675 188 688Q227 701 281 701Q344 701 392 681Q439 661 472 629Q504 597 520 558Q537 520 537 482Q537 445 524 420Q512 394 496 380Q479 365 468 359Q477 353 491 342Q505 330 518 312Q532 294 542 270Q551 247 551 217Q551 148 516 94Q481 41 420 10Q359 -21 281 -21Z"],"4":[0.551,"M430 -8Q385 -8 366 6Q347 19 343 40Q339 62 339 84V188H96Q51 188 32 202Q13 215 9 236Q5 258 5 280Q5 291 6 298Q6 305 8 312L85 623Q98 678 123 689Q148 700 198 688Q235 678 256 660Q276 641 270 615L208 360H339V605Q339 627 343 646Q347 666 366 679Q386 692 432 692Q477 692 496 678Q515 665 519 644Q523 623 523 600V83Q523 60 518 39Q514 18 495 5Q476 -8 430 -8Z"],"5":[0.493,"M236 -22Q189 -22 153 -12Q117 -1 92 13Q68 27 56 38Q43 48 43 48Q28 61 16 76Q5 90 5 109Q5 125 14 142Q23 158 42 177Q57 194 72 202Q88 211 104 211Q119 211 134 204Q150 196 172 178Q172 178 178 174Q183 170 196 166Q208 162 230 162Q251 162 266 169Q280 176 288 188Q295 201 295 219Q295 236 287 249Q279 262 265 270Q251 277 233 277Q221 277 212 274Q204 271 200 268Q195 264 194 263Q184 254 171 246Q158 239 138 239Q123 239 107 244Q91 249 73 259Q41 276 28 289Q16 302 16 318L53 602Q55 617 61 638Q67 660 86 676Q105 693 145 693L374 692Q397 692 418 688Q438 684 452 664Q465 645 465 598Q465 555 452 536Q440 518 420 514Q400 511 379 511H225L218 458Q221 459 224 459Q227 459 230 460Q232 460 235 460H240Q287 460 330 442Q373 423 406 390Q440 357 460 315Q479 273 479 226Q479 156 447 100Q415 44 360 11Q305 -22 236 -22Z"],"6":[0.521,"M267 -21Q188 -21 132 14Q75 48 44 112Q14 177 14 266Q14 342 32 407Q50 472 84 524Q117 577 164 614Q212 651 272 671Q331 691 400 691Q422 691 442 687Q462 683 475 664Q488 645 488 599Q488 554 474 535Q461 516 440 512Q419 508 396 508Q351 508 320 496Q288 484 268 466Q247 448 235 430Q223 412 218 400Q214 388 214 388L202 399Q202 399 212 404Q223 408 240 412Q256 416 274 416Q337 416 390 387Q443 358 475 311Q507 264 507 208Q507 144 475 92Q443 40 388 10Q334 -21 267 -21ZM263 150Q285 150 299 156Q313 161 320 173Q326 185 326 203Q326 218 319 229Q312 240 299 246Q286 252 269 252Q249 252 234 246Q218 240 210 230Q202 219 202 205Q202 186 208 174Q214 161 228 156Q241 150 263 150Z"],"7":[0.522,"M193 -9Q148 -9 129 1Q110 11 106 30Q101 48 101 71Q101 123 114 171Q126 219 146 263Q167 307 190 346Q214 384 236 416Q258 447 274 470Q291 493 296 507H96Q74 507 53 512Q32 516 18 535Q5 554 5 599Q5 644 18 663Q31 682 50 686Q70 690 91 690H426Q472 690 490 676Q509 663 513 642Q517 621 517 598Q517 559 500 516Q483 472 457 426Q431 381 401 334Q371 288 345 242Q319 196 302 152Q285 109 285 69Q285 47 280 29Q276 11 256 1Q237 -9 193 -9Z"],"8":[0.541,"M273 -22Q200 -22 142 10Q83 41 48 96Q14 150 14 219Q14 252 25 280Q36 307 51 327Q66 347 78 358Q91 370 94 372Q97 375 84 366Q99 356 94 360Q88 363 74 379Q59 395 46 422Q34 449 34 485Q34 547 66 596Q98 646 152 676Q207 705 273 705Q338 705 391 676Q444 646 476 595Q507 544 507 481Q507 457 499 436Q491 414 480 398Q469 381 460 371Q451 361 450 359Q448 357 458 366Q446 375 449 372Q452 370 464 358Q477 346 492 326Q506 306 516 278Q527 251 527 219Q527 162 504 117Q481 72 444 41Q406 10 362 -6Q317 -22 273 -22ZM272 153Q295 153 311 160Q327 168 336 182Q344 196 344 215Q344 234 336 248Q327 261 310 268Q294 275 270 275Q247 275 230 268Q214 261 206 248Q197 234 197 215Q197 196 206 182Q215 168 232 160Q248 153 272 153ZM272 444Q289 444 300 449Q312 454 318 464Q324 473 324 486Q324 499 318 508Q311 518 300 523Q288 528 271 528Q255 528 243 523Q231 518 225 508Q219 499 219 486Q219 473 226 464Q232 454 244 449Q256 444 272 444Z"],"9":[0.521,"M117 -10Q96 -10 76 -6Q57 -1 44 18Q32 37 32 82Q32 128 46 146Q59 165 80 169Q102 173 125 173Q170 173 202 185Q233 197 254 215Q274 233 286 251Q297 269 302 281Q306 293 306 293L319 282Q319 282 308 278Q298 274 281 270Q264 265 246 265Q184 265 131 294Q78 323 46 370Q14 417 14 472Q14 537 46 589Q78 641 132 672Q186 702 253 702Q332 702 389 668Q446 633 476 569Q507 505 507 415Q507 339 489 274Q471 208 438 156Q404 103 356 66Q308 29 248 10Q188 -10 117 -10ZM252 429Q273 429 288 434Q303 440 311 451Q319 462 319 476Q319 496 312 508Q306 520 292 526Q279 531 257 531Q235 531 221 526Q207 520 200 508Q194 497 194 478Q194 464 202 452Q209 441 222 435Q235 429 252 429Z"],".":[0.22,"M110 -10Q57 -10 36 11Q14 32 14 84Q14 121 24 142Q33 163 54 172Q75 182 111 182Q164 182 185 160Q206 139 206 85Q206 50 197 29Q188 8 167 -1Q146 -10 110 -10Z"],",":[0.223,"M42 -157Q42 -157 36 -155Q29 -153 22 -144Q16 -135 16 -113Q16 -87 24 -78Q33 -69 38 -68Q40 -66 56 -52Q72 -39 76 -8Q63 -5 52 0Q42 6 34 13Q20 27 18 48Q15 69 15 88Q16 110 20 132Q24 153 44 168Q65 182 113 182Q167 182 189 160Q203 146 206 126Q208 105 208 85Q208 75 208 66Q207 56 205 47Q200 -10 176 -56Q153 -102 118 -130Q83 -157 42 -157Z"],"%":[0.779,"M194 -27Q180 -19 172 -10Q163 -2 162 9Q161 20 169 33L529 712Q537 726 546 732Q555 739 567 738Q579 737 594 728Q610 719 618 710Q626 700 626 690Q626 681 618 669L256 -14Q249 -28 240 -33Q232 -38 220 -36Q209 -34 194 -27ZM194 328Q119 328 74 378Q28 428 28 510Q28 594 72 644Q117 694 193 694Q272 694 316 646Q360 597 360 511Q360 424 317 376Q274 328 194 328ZM193 458Q218 458 229 471Q240 484 240 512Q240 541 230 552Q219 564 193 564Q168 564 158 552Q147 541 147 512Q147 483 158 470Q168 458 193 458ZM586 -11Q511 -11 465 39Q419 89 419 171Q419 256 464 306Q509 355 585 355Q664 355 708 307Q751 259 751 172Q751 84 708 36Q666 -11 586 -11ZM585 119Q611 119 622 132Q632 144 632 173Q632 202 622 214Q611 225 585 225Q560 225 550 213Q539 201 539 172Q539 143 550 131Q560 119 585 119Z"],"+":[0.49,"M245 24Q204 24 187 36Q170 49 166 68Q163 87 163 107V404Q163 424 166 442Q170 461 188 473Q205 485 246 485Q287 485 304 473Q321 461 324 442Q328 423 328 403V106Q328 86 324 67Q321 48 304 36Q287 24 245 24ZM91 172Q73 172 55 176Q37 179 26 196Q14 214 14 255Q14 297 26 314Q39 331 58 334Q78 338 98 338H394Q414 338 433 334Q452 331 464 314Q476 296 476 254Q476 213 464 196Q453 179 436 176Q418 172 399 172Z"],"-":[0.403,"M90 174Q75 174 57 178Q39 181 26 198Q14 216 14 258Q14 299 27 316Q40 332 58 336Q76 339 91 339H312Q328 339 346 336Q364 332 376 315Q389 298 389 257Q389 216 377 198Q365 181 348 178Q330 174 312 174Z"],"−":[0.54,"M92 170Q76 170 58 174Q40 177 27 195Q14 213 14 256Q14 298 27 315Q40 332 58 336Q77 339 93 339H447Q464 339 482 336Q501 332 514 314Q526 297 526 255Q526 212 514 194Q501 177 483 174Q465 170 446 170Z"],"×":[0.485,"M360 245 437 168Q460 147 468 128Q475 110 468 92Q461 73 439 51Q417 29 398 22Q380 14 362 22Q343 29 321 51L243 129L165 51Q143 29 124 22Q106 14 88 22Q69 29 47 51Q25 73 18 92Q11 110 19 128Q27 147 49 168L126 245L46 325Q25 346 18 364Q11 382 18 400Q25 419 47 441Q70 462 88 469Q107 476 126 469Q144 462 165 441L243 363L321 441Q342 462 360 469Q379 476 398 469Q417 462 439 441Q461 419 468 400Q475 382 468 364Q461 346 440 325Z"],"€":[0.569,"M352 -7Q311 -7 275 4Q239 14 208 35Q178 56 155 86Q132 116 116 156Q99 195 90 243Q86 281 84 320Q83 359 84 397Q85 435 87 469Q97 533 119 578Q141 623 170 652Q199 680 231 696Q263 712 294 718Q326 725 352 725H468Q490 725 510 721Q530 717 542 698Q555 679 555 634Q555 589 542 570Q528 551 508 548Q487 544 464 544H352Q345 544 336 543Q328 542 318 538Q308 535 299 527Q290 519 282 504Q275 489 271 465Q265 431 263 394Q261 357 263 321Q265 285 270 252Q276 230 284 215Q291 200 299 192Q307 183 316 179Q325 175 334 174Q343 173 352 173H465Q488 173 508 169Q529 165 542 146Q555 127 555 82Q555 39 542 20Q530 1 510 -3Q491 -7 470 -7ZM63 224Q49 224 36 226Q22 229 14 242Q5 254 5 284Q5 313 14 324Q24 336 38 338Q51 340 62 340H445Q457 340 470 338Q484 335 494 323Q503 311 503 282Q503 254 494 242Q486 229 472 226Q459 224 445 224ZM63 377Q49 377 36 380Q22 382 14 394Q5 407 5 436Q5 465 14 477Q24 489 38 492Q51 494 62 494H445Q457 494 470 492Q484 489 494 476Q503 464 503 434Q503 406 494 394Q486 382 472 380Q459 377 445 377Z"],"$":[0.442,"M428 226Q428 189 418 160Q408 130 390 108Q371 85 344 70Q318 55 285 47V-7Q285 -26 282 -44Q279 -62 266 -74Q252 -85 220 -85Q189 -85 176 -73Q162 -61 160 -43Q157 -25 157 -7V47Q132 53 110 64Q87 75 68 90Q50 105 35 124Q12 156 15 178Q18 199 49 229Q68 246 86 248Q105 251 122 242Q140 232 154 214Q171 194 185 186Q199 177 218 177Q239 177 252 182Q265 187 271 198Q277 208 277 224Q277 242 252 250Q228 257 191 265Q154 273 118 290Q99 299 82 312Q65 325 52 344Q39 362 32 386Q24 411 24 444Q24 477 33 504Q42 531 60 552Q77 572 102 586Q126 600 157 607V653Q157 672 160 690Q162 707 176 718Q189 730 221 730Q252 730 266 718Q279 706 282 688Q285 671 285 652V609Q308 605 326 596Q344 586 367 567Q395 543 398 526Q400 509 377 475Q362 451 346 441Q329 431 312 434Q295 437 275 450Q268 455 262 461Q255 467 244 471Q234 475 213 475Q205 475 198 472Q191 470 186 466Q180 461 176 455Q173 449 173 443Q173 425 188 416Q204 407 230 402Q255 397 284 391Q310 385 336 375Q361 365 382 347Q403 329 416 300Q428 271 428 226Z"],"£":[0.628,"M150 -9Q112 -9 88 14Q65 38 65 76Q65 100 74 115Q83 130 96 144Q108 157 117 176Q126 194 126 224Q126 226 124 238Q121 251 119 261H71Q55 261 40 264Q25 268 15 284Q5 299 5 333Q5 369 16 384Q27 399 44 402Q60 405 77 405H88V425Q88 462 95 493Q102 524 116 554Q137 597 174 628Q212 659 260 676Q309 693 364 693Q417 693 456 682Q495 670 522 655Q549 640 563 628Q577 616 578 614Q604 583 605 552Q606 522 576 493Q545 465 512 466Q478 466 456 494Q454 496 446 503Q437 510 418 516Q399 523 367 523Q332 523 308 512Q283 500 270 478Q258 456 258 424V405H345Q362 405 378 402Q393 399 403 384Q413 369 413 332Q413 298 403 283Q393 268 378 264Q362 261 346 261H293Q295 251 296 238Q297 225 297 220Q297 211 296 201Q295 191 294 181Q292 171 289 161H538Q559 161 578 158Q598 154 610 136Q623 118 623 75Q623 33 610 16Q597 -2 578 -6Q558 -9 537 -9Z"],"¥":[0.63,"M584 676Q628 646 632 618Q636 591 610 553L411 255V80Q411 58 407 37Q403 16 384 2Q365 -11 319 -11Q273 -11 254 2Q235 16 231 38Q227 59 227 82V255L28 553Q0 592 6 620Q12 648 55 676Q102 708 130 700Q157 692 183 651L319 433L455 651Q484 695 510 700Q537 705 584 676ZM164 65Q148 65 131 68Q114 70 102 83Q90 96 90 125Q90 154 103 166Q116 178 134 180Q152 183 168 183H463Q480 183 498 180Q515 178 528 166Q540 154 540 124Q540 95 528 82Q517 70 500 68Q483 65 466 65ZM164 226Q148 226 131 228Q114 231 102 244Q90 257 90 286Q90 321 109 333Q128 345 164 345H467Q505 345 522 332Q540 320 540 285Q540 256 528 244Q517 231 500 228Q483 226 466 226Z"],"/":[0.489,"M60 -46Q14 -24 6 -2Q-3 19 16 60L316 687Q330 715 344 727Q359 739 380 737Q400 735 429 721Q462 705 476 690Q489 676 487 658Q485 639 471 610L172 -11Q153 -54 130 -60Q106 -65 60 -46Z"],":":[0.221,"M111 287Q58 287 36 308Q15 329 15 381Q15 418 24 439Q34 460 55 470Q76 479 112 479Q165 479 186 458Q207 436 207 382Q207 347 198 326Q189 305 168 296Q147 287 111 287ZM110 -10Q57 -10 36 11Q14 32 14 84Q14 121 24 142Q33 163 54 172Q75 182 111 182Q164 182 185 160Q206 139 206 85Q206 50 197 29Q188 8 167 -1Q146 -10 110 -10Z"]," ":[0.235,""],"a":[0.557,"M436 -7Q391 -7 370 8Q348 23 349 42H363Q358 35 344 24Q329 12 305 2Q281 -7 246 -7Q201 -7 160 14Q118 34 86 70Q53 106 34 152Q15 197 15 247Q15 296 34 341Q53 386 86 422Q119 457 160 478Q201 498 246 498Q280 498 304 488Q327 478 342 466Q356 454 361 446H350Q349 471 370 485Q392 499 437 499Q482 499 500 486Q519 472 523 451Q527 430 527 408V83Q527 61 523 40Q519 19 500 6Q482 -7 436 -7ZM271 174Q290 174 306 184Q321 194 330 210Q340 227 340 246Q340 266 330 282Q321 298 305 308Q289 318 269 318Q249 318 232 308Q216 298 206 282Q196 265 196 245Q196 226 206 210Q217 194 234 184Q251 174 271 174Z"],"b":[0.554,"M308 -7Q259 -7 223 14Q187 36 164 72Q141 109 130 154Q119 200 120 249Q121 297 132 342Q144 387 167 422Q190 457 225 478Q260 498 308 498Q352 498 394 477Q435 456 468 420Q501 385 520 340Q539 295 539 247Q539 197 520 151Q501 105 468 70Q436 34 394 14Q353 -7 308 -7ZM284 173Q304 173 320 183Q337 193 347 210Q357 226 357 245Q357 265 348 282Q338 298 322 308Q305 317 285 317Q265 317 248 307Q232 297 222 281Q213 265 213 245Q213 226 223 210Q233 193 249 183Q265 173 284 173ZM120 -8Q75 -8 56 6Q37 19 34 40Q30 61 30 83V638Q30 661 34 682Q38 702 57 715Q76 728 121 728Q166 728 184 714Q202 701 205 680Q208 659 207 637V42Q200 16 180 4Q161 -8 120 -8Z"],"c":[0.503,"M287 -14Q246 -14 200 2Q155 19 115 52Q75 84 50 133Q25 182 25 247Q25 311 50 360Q75 408 114 440Q154 472 200 488Q245 505 285 505Q323 505 351 497Q379 489 397 480Q415 470 423 465Q443 453 460 438Q478 422 478 396Q478 383 473 370Q468 356 457 339Q421 284 385 284Q369 284 357 290Q345 295 335 302Q325 309 314 314Q302 320 285 320Q265 320 248 310Q231 300 221 284Q211 267 211 246Q211 225 221 208Q231 191 248 181Q264 171 283 171Q297 171 306 174Q316 177 321 180Q326 184 327 184Q341 192 354 199Q366 206 379 206Q396 206 414 194Q432 181 454 153Q475 127 478 104Q480 82 466 62Q452 43 423 25Q420 23 402 14Q385 4 356 -5Q327 -14 287 -14Z"],"d":[0.554,"M246 -7Q201 -7 160 14Q118 34 86 70Q53 105 34 151Q15 197 15 247Q15 295 34 340Q53 385 86 420Q119 456 160 477Q202 498 246 498Q294 498 329 478Q364 457 387 422Q410 387 422 342Q433 297 434 249Q435 200 424 154Q413 109 390 72Q367 36 332 14Q296 -7 246 -7ZM270 173Q289 173 305 183Q321 193 331 210Q341 226 341 245Q341 265 332 281Q322 297 306 307Q290 317 269 317Q249 317 232 308Q216 298 206 282Q197 265 197 245Q197 226 207 210Q217 193 234 183Q251 173 270 173ZM434 -8Q394 -8 374 4Q354 16 347 42V637Q347 659 350 680Q352 701 370 714Q388 728 433 728Q479 728 498 715Q516 702 520 682Q524 661 524 638V83Q524 61 520 40Q516 19 498 6Q479 -8 434 -8Z"],"e":[0.535,"M288 -20Q213 -20 161 4Q109 29 77 68Q45 108 30 154Q15 200 15 243Q15 322 50 382Q85 442 147 476Q209 510 289 510Q351 510 395 490Q439 470 466 439Q494 408 507 373Q520 338 520 308Q520 251 492 221Q464 191 420 191H207Q211 175 224 164Q236 152 255 146Q274 139 296 139Q318 139 335 142Q352 144 364 148Q377 152 388 156Q398 160 406 162Q415 165 423 165Q441 165 456 153Q471 141 483 117Q490 104 493 92Q496 81 496 71Q496 41 472 21Q447 1 401 -10Q355 -20 288 -20ZM207 285H319Q333 285 340 291Q346 297 346 309Q346 322 338 331Q331 340 318 344Q305 349 287 349Q263 349 245 340Q227 330 218 316Q208 301 207 285Z"],"f":[0.419,"M180 -10Q136 -10 117 4Q98 17 94 38Q90 60 90 82V533Q90 565 102 600Q114 634 140 664Q165 693 204 712Q244 730 299 730Q321 730 342 726Q363 722 376 704Q390 685 390 639Q390 594 376 575Q362 556 341 552Q320 549 298 549Q291 549 286 548Q281 547 278 546Q275 544 274 541Q272 538 272 535V80Q272 58 268 38Q264 17 244 4Q225 -10 180 -10ZM69 493H186L324 498Q346 498 366 494Q387 490 400 471Q414 452 414 406Q414 364 400 345Q387 326 366 321Q346 316 323 316L196 319H65Q31 321 18 341Q5 361 5 407Q5 450 21 472Q37 493 69 493Z"],"g":[0.546,"M265 -220Q230 -220 194 -210Q157 -201 126 -185Q95 -169 76 -150Q57 -132 57 -114Q57 -94 64 -77Q72 -60 87 -44Q103 -27 115 -17Q127 -7 144 -7Q159 -7 170 -14Q182 -21 194 -30Q206 -38 224 -45Q241 -52 268 -52Q283 -52 296 -46Q309 -39 318 -28Q328 -16 334 0Q340 15 340 33V445Q344 475 365 488Q386 501 429 501Q473 501 491 488Q509 475 512 454Q516 434 516 412V27Q516 -32 494 -78Q471 -124 434 -156Q397 -187 353 -204Q309 -220 265 -220ZM240 6Q196 6 156 26Q115 46 83 81Q51 116 32 160Q14 205 14 254Q14 301 32 345Q51 389 84 424Q116 458 156 478Q197 499 240 499Q284 499 312 481Q341 463 358 430Q374 397 381 352Q388 306 388 251Q388 175 376 120Q363 65 331 36Q299 6 240 6ZM264 182Q283 182 298 192Q314 202 324 218Q333 234 333 252Q333 272 324 288Q314 304 298 314Q282 323 262 323Q243 323 227 313Q211 303 202 287Q192 271 192 252Q192 234 202 218Q212 202 228 192Q245 182 264 182Z"],"h":[0.563,"M118 -9Q73 -9 54 4Q35 18 32 39Q28 60 28 82V638Q28 661 32 682Q36 702 55 715Q74 728 119 728Q164 728 182 714Q201 701 205 680Q209 660 209 637V455Q224 469 250 484Q275 498 309 498Q373 498 424 464Q475 431 505 374Q535 317 535 245V81Q535 59 531 38Q527 18 508 4Q490 -9 444 -9Q400 -9 380 4Q361 17 357 38Q353 59 353 83V246Q353 268 345 284Q337 299 322 308Q307 317 286 317Q259 317 236 300Q213 283 209 261V81Q209 59 205 38Q201 17 182 4Q164 -9 118 -9Z"],"i":[0.251,"M125 -9Q80 -9 61 4Q42 18 38 39Q35 60 35 82V408Q35 430 39 450Q43 471 62 484Q81 498 126 498Q171 498 190 484Q208 471 212 450Q216 429 216 406V81Q216 59 212 38Q208 17 190 4Q171 -9 125 -9ZM125 547Q80 547 61 560Q42 574 38 595Q35 616 35 638Q35 661 39 682Q43 702 62 715Q81 728 126 728Q171 728 190 714Q208 701 212 680Q216 659 216 637Q216 615 212 594Q208 573 190 560Q171 547 125 547Z"],"j":[0.234,"M-44 -219Q-65 -219 -85 -215Q-105 -211 -118 -192Q-132 -174 -132 -129Q-132 -87 -118 -68Q-105 -50 -84 -46Q-64 -41 -42 -41Q-34 -41 -22 -38Q-10 -36 2 -28Q13 -20 20 -5Q28 10 28 35V419Q28 439 32 458Q36 477 55 490Q74 502 118 502Q162 502 180 488Q199 475 202 454Q206 434 206 412V29Q206 -31 183 -78Q160 -124 123 -156Q86 -187 42 -203Q-2 -219 -44 -219ZM116 549Q65 549 46 568Q28 587 28 639Q28 690 47 708Q66 727 118 727Q169 727 188 708Q206 690 206 639Q206 587 187 568Q168 549 116 549Z"],"k":[0.512,"M463 156Q500 123 502 94Q505 64 469 26Q442 -2 422 -10Q403 -19 384 -10Q365 -2 339 21L216 136V81Q216 59 212 38Q208 17 190 4Q171 -9 125 -9Q80 -9 61 4Q42 18 38 39Q35 60 35 82V639Q35 662 39 682Q43 703 62 716Q81 730 126 730Q171 730 190 716Q208 703 212 682Q216 661 216 638V362L301 445Q325 468 346 476Q367 485 388 478Q408 470 431 445Q470 403 468 377Q467 351 431 315L350 244Z"],"l":[0.311,"M242 -9Q196 -9 162 -5Q127 -1 103 11Q79 23 64 46Q49 68 42 104Q35 141 35 196V639Q35 662 39 682Q43 703 62 716Q81 730 126 730Q171 730 190 716Q208 703 212 682Q216 661 216 638V207Q216 192 216 184Q217 175 220 171Q222 167 228 166Q233 166 243 166Q256 166 270 162Q285 159 296 142Q306 124 306 81Q306 36 296 17Q285 -2 270 -6Q255 -9 242 -9Z"],"m":[0.791,"M118 -9Q73 -9 54 4Q35 18 32 39Q28 60 28 82V409Q28 432 32 452Q36 473 55 486Q74 499 120 499Q165 499 186 482Q206 464 206 425L189 430Q189 430 196 440Q204 451 218 465Q233 479 254 490Q275 500 302 500Q333 500 359 492Q385 484 406 468Q428 451 444 427Q455 440 474 457Q493 474 520 487Q546 500 579 500Q638 500 680 470Q721 440 742 383Q764 326 764 245V82Q764 60 760 39Q756 18 737 4Q718 -9 672 -9Q627 -9 608 5Q589 19 586 40Q582 61 582 83V246Q582 270 576 286Q571 301 560 309Q550 317 534 317Q517 317 506 310Q496 303 492 288Q487 272 487 245V82Q487 60 483 39Q479 18 460 4Q441 -9 395 -9Q350 -9 331 5Q312 19 308 40Q305 61 305 83V246Q305 270 300 286Q295 302 284 310Q274 317 257 317Q237 317 227 307Q217 297 214 281Q210 265 210 246V81Q210 59 206 38Q202 17 183 4Q164 -9 118 -9Z"],"n":[0.566,"M120 -8Q75 -8 56 6Q37 19 34 40Q30 61 30 83V412Q30 434 34 454Q38 474 57 486Q76 499 121 499Q162 499 180 488Q199 478 204 463Q209 448 208 436Q208 423 210 420L202 414Q201 429 214 444Q226 459 246 472Q267 484 290 492Q314 499 335 499Q385 499 423 480Q461 461 486 426Q512 392 525 346Q538 300 538 246V82Q538 60 534 39Q530 18 512 5Q493 -8 447 -8Q401 -8 382 6Q363 19 359 40Q355 61 355 83V246Q355 269 346 285Q338 301 322 310Q307 318 284 318Q262 318 246 309Q229 300 220 284Q211 268 211 246V82Q211 60 207 39Q203 18 184 5Q166 -8 120 -8Z"],"o":[0.558,"M280 -18Q234 -18 187 0Q140 19 100 54Q61 88 38 136Q14 185 14 245Q14 300 35 348Q56 396 92 432Q129 469 176 490Q224 511 278 511Q352 511 412 476Q472 440 508 380Q544 320 544 246Q544 183 520 134Q496 85 457 51Q418 17 372 0Q325 -18 280 -18ZM278 165Q293 165 312 172Q332 180 346 198Q361 216 361 247Q361 272 350 290Q340 308 321 318Q302 328 277 328Q255 328 237 318Q219 307 208 288Q197 270 197 246Q197 216 211 198Q225 180 244 172Q263 165 278 165Z"],"p":[0.541,"M300 3Q251 3 215 23Q179 43 156 78Q133 112 122 156Q111 200 112 249Q113 297 124 342Q136 387 159 422Q182 457 217 478Q252 498 300 498Q344 498 386 477Q427 456 460 420Q493 385 512 340Q531 295 531 247Q531 197 512 152Q493 108 460 74Q428 41 386 22Q345 3 300 3ZM115 -221Q71 -221 52 -208Q33 -195 30 -175Q26 -155 26 -133V410Q26 432 30 452Q33 472 52 486Q70 499 114 499Q149 499 172 490Q195 480 205 460V-132Q207 -154 202 -174Q198 -195 179 -208Q160 -221 115 -221ZM276 173Q296 173 312 183Q329 193 339 210Q349 226 349 245Q349 265 340 282Q330 298 314 308Q297 317 277 317Q257 317 240 307Q224 297 214 281Q205 265 205 245Q205 226 215 210Q225 193 241 183Q257 173 276 173Z"],"q":[0.543,"M241 3Q196 3 154 22Q113 41 80 74Q48 108 29 152Q10 197 10 247Q10 295 29 340Q48 385 81 420Q114 456 156 477Q197 498 241 498Q289 498 324 478Q359 457 382 422Q405 387 416 342Q428 297 429 249Q430 200 419 156Q408 112 385 78Q362 43 326 23Q291 3 241 3ZM265 173Q284 173 300 183Q316 193 326 210Q336 226 336 245Q336 265 326 281Q317 297 301 307Q285 317 264 317Q244 317 228 308Q211 298 202 282Q192 265 192 245Q192 226 202 210Q212 193 229 183Q246 173 265 173ZM426 -221Q382 -221 362 -208Q343 -195 339 -174Q335 -154 336 -132V460Q343 474 355 482Q367 491 386 495Q404 499 427 499Q471 499 490 486Q508 472 512 452Q515 432 515 410V-133Q515 -155 512 -175Q508 -195 490 -208Q471 -221 426 -221Z"],"r":[0.432,"M120 -9Q75 -9 56 4Q37 18 34 40Q30 61 30 83V409Q30 432 34 452Q38 473 57 486Q76 499 121 499Q165 499 184 487Q202 475 206 460Q210 446 210 438L194 444Q194 444 202 453Q210 462 226 474Q241 486 262 495Q284 504 311 504Q320 504 334 502Q347 501 362 497Q378 493 392 485Q405 477 414 464Q422 451 422 432Q422 382 400 347Q379 312 344 312Q325 312 317 314Q309 317 306 320Q302 322 298 324Q293 327 281 327Q266 327 254 324Q241 320 232 313Q222 306 217 296Q212 287 212 276V81Q212 59 208 38Q204 17 185 4Q166 -9 120 -9Z"],"s":[0.457,"M219 -18Q191 -18 156 -12Q122 -5 90 8Q57 20 36 37Q15 54 15 76Q15 86 20 98Q24 111 32 126Q40 141 52 158Q59 168 68 173Q78 178 91 178Q109 178 126 170Q143 163 160 154Q177 144 196 136Q214 129 235 129Q254 129 264 133Q273 137 273 145Q273 153 266 158Q260 163 248 166Q237 170 222 173Q207 176 190 180Q173 184 155 190Q132 197 110 208Q88 220 70 239Q53 258 42 285Q32 312 32 351Q32 403 56 438Q80 473 127 491Q174 509 243 509Q260 509 277 507Q294 505 312 501Q329 497 346 490Q364 484 382 476Q419 460 420 432Q421 403 399 372Q387 353 374 344Q362 334 349 334Q333 334 314 343Q295 352 274 361Q253 370 232 370Q220 370 212 368Q203 365 199 360Q195 356 195 350Q195 339 202 332Q210 326 222 322Q235 318 252 315Q268 312 287 309Q313 305 340 296Q368 288 391 272Q414 256 428 228Q442 200 442 155Q442 70 386 26Q329 -18 219 -18Z"],"t":[0.429,"M302 -9Q249 -9 210 3Q171 15 146 40Q120 65 108 103Q95 141 95 192V580Q95 603 99 622Q103 642 122 654Q141 667 186 667Q230 667 249 654Q268 640 272 619Q276 598 276 576V201Q276 190 278 182Q279 175 282 171Q285 167 290 165Q295 163 303 163Q329 163 350 159Q370 155 382 138Q393 121 393 81Q393 36 379 17Q365 -2 344 -6Q323 -9 302 -9ZM74 493H191L329 498Q351 498 372 494Q392 490 406 471Q419 452 419 406Q419 364 406 345Q392 326 372 321Q351 316 328 316L201 319H70Q36 321 23 341Q10 361 10 407Q10 450 26 472Q42 493 74 493Z"],"u":[0.568,"M257 -7Q209 -7 168 12Q126 31 95 66Q64 100 47 146Q30 192 30 246V409Q30 432 34 452Q38 473 57 486Q76 500 121 500Q167 500 186 486Q204 473 208 452Q212 431 212 408V246Q212 223 220 207Q229 191 246 182Q262 174 284 174Q306 174 322 183Q338 192 347 208Q356 224 356 246V410Q356 433 360 454Q364 474 383 487Q402 500 447 500Q493 500 512 486Q530 473 534 452Q538 431 538 409V80Q538 58 534 38Q530 18 511 5Q492 -8 447 -8Q414 -8 396 0Q377 7 369 18Q361 30 360 42Q358 53 358 61L375 56Q375 56 367 46Q359 37 344 24Q328 12 306 2Q285 -7 257 -7Z"],"v":[0.577,"M288 -14Q260 -14 240 -3Q219 8 208 30L31 367Q9 410 17 439Q25 468 71 490Q118 513 145 506Q172 499 194 449L288 235L382 449Q405 501 432 507Q459 513 505 490Q552 467 559 438Q566 408 545 367L368 30Q357 8 337 -3Q317 -14 288 -14Z"],"w":[0.737,"M235 -12Q203 -12 186 1Q168 14 160 31Q152 48 147 59L14 386Q6 414 6 434Q7 453 20 467Q34 481 63 492Q109 512 138 504Q168 495 181 455L235 306L282 435Q286 445 294 460Q302 475 320 488Q337 500 367 500Q400 500 418 488Q436 475 445 460Q454 444 457 434L503 306L551 439Q568 483 596 499Q623 515 668 495Q710 476 726 450Q742 423 724 384L590 59Q585 47 577 30Q569 13 552 0Q535 -12 504 -12Q472 -12 455 -1Q438 10 430 26Q421 43 415 59L369 182L323 59Q315 38 308 22Q301 6 285 -3Q269 -12 235 -12Z"],"x":[0.538,"M491 471Q517 445 524 425Q532 405 524 386Q515 367 491 343L172 21Q149 -2 130 -10Q111 -19 92 -11Q72 -3 46 21Q21 47 14 67Q6 87 15 106Q24 126 46 148L365 471Q402 506 428 508Q454 509 491 471ZM46 471Q71 496 90 504Q110 511 130 503Q149 495 172 471L491 148Q514 125 523 106Q532 87 525 67Q518 47 491 21Q465 -4 446 -12Q427 -19 408 -10Q390 -2 365 21L46 343Q23 366 14 385Q6 404 14 424Q21 445 46 471Z"],"y":[0.576,"M189 -214Q140 -192 132 -166Q124 -139 145 -96L388 448Q409 495 433 504Q457 513 507 493Q555 471 564 446Q572 421 553 379L308 -170Q288 -217 264 -226Q239 -236 189 -214ZM270 6 32 366Q6 406 11 432Q16 459 59 486Q106 515 132 508Q157 502 184 461L346 216Z"],"z":[0.545,"M104 -9Q67 -9 40 18Q14 45 14 82Q14 100 20 116Q27 133 41 146L233 318H126Q104 318 83 322Q62 326 48 345Q34 364 34 409Q34 454 48 472Q62 491 83 495Q104 499 126 499H429Q466 499 492 473Q519 447 519 410Q519 391 512 374Q505 356 493 345L306 173H441Q464 173 484 169Q505 165 518 146Q531 126 531 81Q531 36 518 17Q504 -2 484 -6Q463 -9 440 -9Z"],"A":[0.711,"M690 118Q705 88 706 67Q707 46 693 30Q679 14 648 -2Q600 -25 574 -16Q548 -8 525 41L355 389L187 40Q163 -7 137 -16Q111 -24 64 -1Q33 14 18 30Q4 46 5 67Q6 88 21 118L272 638Q284 662 308 676Q331 691 356 691Q374 691 390 684Q405 678 418 666Q431 654 439 637ZM197 136 273 292H438L514 136Z"],"B":[0.609,"M121 -8Q76 -8 57 6Q38 19 34 40Q30 62 30 85V601Q30 623 34 644Q38 665 57 678Q76 692 122 692H356Q417 692 465 662Q513 633 541 584Q569 535 569 478Q569 459 566 440Q562 420 554 402Q547 383 536 366Q553 345 565 320Q577 296 583 270Q589 245 589 219Q588 171 570 130Q553 88 522 58Q491 27 451 10Q411 -8 366 -8ZM213 175H356Q363 175 375 178Q387 180 396 192Q406 203 406 230Q406 244 404 254Q401 263 396 268Q391 274 384 276Q378 279 370 280Q361 281 351 281H338Q298 281 281 298Q264 315 264 358Q264 399 282 416Q301 432 343 432H355Q363 432 369 433Q375 434 378 438Q382 442 384 450Q386 457 386 470Q386 493 376 501Q365 509 334 509H213Z"],"C":[0.631,"M376 -19Q337 -19 289 -6Q241 6 192 33Q144 60 104 103Q63 146 38 206Q14 266 14 345Q14 421 38 479Q63 537 103 579Q143 621 192 647Q240 673 289 686Q338 698 379 698Q430 698 469 686Q508 673 532 660Q557 646 563 642Q583 629 600 614Q618 598 618 572Q618 559 612 545Q607 531 596 516Q576 488 558 475Q541 462 524 462Q511 462 499 468Q487 474 470 485Q463 490 452 496Q441 503 422 508Q403 514 372 514Q346 514 316 504Q285 495 258 474Q231 454 214 420Q197 387 197 340Q197 292 214 259Q232 226 259 206Q286 185 316 176Q347 166 372 166Q398 166 416 170Q434 175 448 183Q463 191 475 199Q486 207 499 213Q512 219 525 219Q542 219 559 205Q576 191 595 162Q606 145 612 130Q617 116 617 104Q617 79 600 64Q582 49 562 37Q555 33 532 19Q509 5 470 -7Q431 -19 376 -19Z"],"D":[0.655,"M119 -8Q76 -8 57 5Q38 18 33 39Q28 60 28 84V601Q28 623 32 644Q36 665 55 678Q74 692 120 691H292Q363 691 426 664Q489 637 538 590Q586 542 614 479Q641 416 641 345Q641 272 614 208Q586 144 538 96Q489 47 426 20Q362 -8 289 -8ZM211 175H292Q337 175 375 198Q413 220 436 258Q458 295 458 341Q458 387 436 425Q413 463 375 486Q337 508 291 508H211Z"],"E":[0.603,"M129 -9Q84 -9 65 4Q46 18 42 40Q38 61 38 83V600Q38 652 58 672Q79 691 132 691H498Q521 691 542 687Q562 683 576 664Q589 645 589 599Q589 554 576 535Q562 516 541 512Q520 508 497 508H221V419H406Q429 419 447 416Q465 412 476 396Q487 380 487 340Q487 302 476 286Q465 269 446 266Q427 263 404 263H221V174H498Q521 174 542 170Q562 166 576 147Q589 128 589 82Q589 37 576 18Q562 -1 541 -5Q520 -9 497 -9Z"],"F":[0.613,"M129 -9Q84 -9 65 4Q46 18 42 40Q38 61 38 83V600Q38 652 58 672Q79 691 132 691H498Q521 691 542 687Q562 683 575 664Q588 645 588 599Q588 554 574 535Q561 516 540 512Q519 508 496 508H221V419H405Q428 419 446 416Q465 412 476 396Q486 379 486 339Q486 301 475 285Q464 269 446 266Q427 263 404 263H221V82Q221 60 217 39Q213 18 194 4Q175 -9 129 -9Z"],"G":[0.719,"M387 -19Q315 -19 252 10Q188 39 139 90Q90 141 62 208Q35 275 35 351Q35 424 63 488Q91 551 140 600Q190 648 255 676Q320 703 394 703Q426 703 463 697Q500 691 536 678Q571 666 597 648Q618 634 636 618Q653 602 653 578Q653 566 647 552Q641 538 630 522Q611 494 592 482Q573 469 556 469Q545 469 534 474Q522 480 502 492Q496 496 479 502Q462 509 438 514Q415 520 389 520Q342 520 303 498Q264 475 241 436Q218 397 218 349Q218 300 242 258Q266 217 306 192Q345 166 391 166Q409 166 426 167Q444 168 461 171Q478 174 491 179V265H417Q399 265 383 268Q367 272 357 288Q347 304 347 343Q347 382 358 398Q369 414 386 417Q403 420 420 420H595Q635 419 651 406Q667 392 670 373Q674 354 674 333V128Q674 100 650 70Q626 41 585 20Q560 7 529 -2Q498 -10 462 -14Q427 -19 387 -19Z"],"H":[0.65,"M530 -8Q485 -8 466 6Q447 19 443 40Q439 62 439 84V600Q439 622 443 643Q447 664 466 678Q485 691 531 691Q577 691 596 678Q614 664 618 643Q622 622 622 599V83Q622 61 618 40Q614 19 595 6Q576 -8 530 -8ZM119 -8Q74 -8 55 6Q36 19 32 40Q28 62 28 84V600Q28 622 32 643Q36 664 55 678Q74 691 120 691Q166 691 184 678Q203 664 207 643Q211 622 211 599V83Q211 61 207 40Q203 19 184 6Q165 -8 119 -8ZM195 263V419H455V263Z"],"I":[0.239,"M119 -9Q74 -9 55 4Q36 18 32 40Q28 61 28 83V600Q28 622 32 643Q36 664 55 678Q74 691 120 691Q166 691 184 678Q203 664 207 643Q211 622 211 599V82Q211 60 207 39Q203 18 184 4Q165 -9 119 -9Z"],"J":[0.531,"M232 -19Q190 -19 156 -7Q122 5 98 21Q75 37 62 49Q50 61 50 61Q37 75 26 90Q15 104 15 123Q15 139 24 156Q32 172 50 191Q67 209 83 218Q99 227 115 227Q135 227 152 215Q168 203 181 189Q185 186 192 180Q199 175 210 170Q221 166 237 166Q253 166 266 172Q280 177 290 188Q299 198 304 212Q309 227 309 245V592Q309 615 314 638Q318 661 338 676Q357 691 403 691Q447 691 466 677Q484 663 488 642Q493 620 493 598V238Q493 185 473 138Q453 92 417 56Q381 21 334 1Q286 -19 232 -19Z"],"K":[0.597,"M131 -9Q86 -9 67 4Q48 18 44 40Q40 61 40 83V600Q40 622 44 643Q48 664 67 678Q86 691 132 691Q178 691 196 678Q215 664 219 643Q223 622 223 599V461L397 660Q420 685 440 695Q460 705 481 699Q502 693 527 669Q568 632 569 604Q570 576 536 540L340 340L537 143Q574 106 572 76Q569 47 528 13Q498 -11 477 -17Q456 -23 438 -12Q420 -2 398 24L223 223V82Q223 60 219 39Q215 18 196 4Q177 -9 131 -9Z"],"L":[0.569,"M141 -9Q96 -9 77 4Q58 18 54 40Q50 61 50 83V600Q50 622 54 643Q58 664 77 678Q96 691 142 691Q188 691 206 678Q225 664 229 643Q233 622 233 599V147H477Q496 147 514 144Q531 141 542 124Q554 108 554 69Q554 31 542 14Q530 -2 512 -6Q495 -9 476 -9Z"],"M":[0.809,"M118 -8Q74 -8 55 5Q36 18 32 39Q28 60 28 84V600Q28 622 32 642Q36 663 55 676Q74 690 120 690Q151 690 166 686Q180 682 186 676Q193 670 200 662L407 396H401L607 661Q617 672 626 678Q634 684 648 687Q663 690 690 690Q735 690 754 676Q773 663 777 642Q781 621 781 598V82Q781 60 777 39Q773 18 754 5Q735 -8 689 -8Q644 -8 625 6Q606 19 602 40Q598 62 598 84V368L481 209Q477 204 469 194Q461 184 446 176Q431 168 404 168Q377 168 362 176Q346 184 338 194Q330 203 326 209L210 367V82Q210 60 206 39Q202 18 183 5Q164 -8 118 -8Z"],"N":[0.67,"M118 -9Q74 -9 55 4Q36 18 32 39Q28 60 28 83V602Q28 624 32 644Q36 664 56 677Q75 690 120 690Q164 690 180 679Q196 668 209 651L459 315V602Q459 624 464 644Q468 664 487 677Q506 690 551 690Q597 690 616 676Q634 663 638 642Q642 621 642 598V82Q642 60 638 39Q634 18 615 4Q596 -9 550 -9Q516 -9 498 -4Q481 2 469 18L210 360V82Q210 60 206 39Q202 18 183 4Q164 -9 118 -9Z"],"O":[0.721,"M365 -20Q292 -20 229 8Q165 35 117 84Q69 133 42 197Q14 262 14 335Q14 411 41 477Q67 543 114 593Q161 643 223 671Q286 699 357 699Q430 699 494 672Q557 644 605 595Q653 546 680 480Q707 415 707 339Q707 265 680 200Q654 135 607 85Q559 36 498 8Q436 -20 365 -20ZM360 163Q394 163 424 176Q454 190 476 214Q499 237 512 269Q524 302 524 339Q524 376 511 408Q498 440 476 464Q453 489 424 502Q394 516 361 516Q327 516 298 502Q268 489 246 464Q223 440 210 408Q197 376 197 339Q197 303 210 271Q223 239 246 214Q268 190 297 176Q327 163 360 163Z"],"P":[0.595,"M126 -8Q81 -8 62 6Q43 19 39 40Q35 62 35 84V600Q35 622 39 643Q43 664 62 678Q81 691 127 691H326Q364 691 408 676Q452 660 492 628Q531 596 556 548Q581 500 581 434Q581 369 556 321Q531 273 492 242Q452 210 408 194Q364 179 325 179H218V83Q218 61 214 40Q210 19 191 6Q172 -8 126 -8ZM218 362H326Q339 362 356 368Q373 375 386 391Q399 407 399 435Q399 456 389 472Q379 489 362 498Q346 508 325 508H218Z"],"Q":[0.782,"M719 158Q762 130 767 102Q772 75 741 31Q719 0 701 -11Q683 -22 662 -16Q642 -10 614 8L558 44Q517 14 468 -3Q419 -20 365 -20Q292 -20 228 8Q165 35 117 84Q69 133 42 198Q14 262 14 335Q14 411 40 477Q67 543 114 593Q161 643 224 671Q286 699 357 699Q430 699 494 672Q557 644 605 595Q653 546 680 480Q707 415 707 339Q707 299 698 261Q690 223 674 188ZM360 163Q394 163 424 176Q454 190 476 214Q499 237 512 270Q524 302 524 339Q524 376 511 408Q498 440 476 464Q453 489 424 502Q394 516 361 516Q327 516 297 502Q267 489 244 464Q222 440 210 408Q197 376 197 339Q197 302 210 270Q223 238 246 214Q268 190 298 176Q327 163 360 163Z"],"R":[0.604,"M126 -8Q81 -8 62 6Q43 19 39 40Q35 62 35 84V600Q35 622 39 643Q43 664 62 678Q81 691 127 691H328Q366 691 410 676Q454 660 493 628Q532 596 557 548Q582 500 582 434Q582 388 568 348Q555 308 528 276Q502 243 464 218Q427 194 379 180H218V83Q218 61 214 40Q210 19 191 6Q172 -8 126 -8ZM545 16Q500 -18 474 -12Q448 -5 418 35L234 285L442 311L566 144Q586 115 592 95Q597 75 586 57Q575 39 545 16ZM218 362H328Q337 362 350 366Q362 369 373 378Q384 386 392 400Q399 414 399 435Q399 456 389 472Q379 489 362 498Q346 508 326 508H218Z"],"S":[0.542,"M271 -19Q210 -19 168 -4Q125 11 98 32Q71 52 57 69Q43 86 40 90Q20 115 16 135Q11 155 22 175Q32 195 57 219Q80 241 102 244Q124 246 146 234Q167 222 187 199Q211 172 228 162Q245 153 267 153Q294 153 311 160Q328 166 336 180Q344 193 344 214Q344 231 327 240Q310 250 282 257Q255 264 221 272Q187 281 154 295Q134 303 115 315Q96 327 80 342Q63 358 51 380Q39 401 32 428Q26 455 26 489Q26 550 56 598Q87 646 140 674Q194 702 262 702Q311 702 346 694Q381 686 404 675Q426 664 438 654Q450 645 453 642Q486 612 489 590Q492 569 465 529Q435 486 406 480Q377 475 339 499Q331 505 323 512Q315 520 302 526Q288 531 261 531Q251 531 241 528Q231 524 224 518Q217 513 212 505Q208 497 208 488Q208 467 224 456Q240 444 266 438Q293 432 325 426Q357 420 390 410Q417 401 442 387Q467 373 486 351Q505 329 516 296Q528 264 528 217Q528 152 503 106Q478 61 438 34Q399 6 354 -6Q310 -19 271 -19Z"],"T":[0.64,"M549 692Q568 692 585 689Q602 686 614 670Q625 654 625 615Q625 577 614 560Q602 544 584 541Q567 538 548 538H410V80Q410 58 406 38Q402 17 384 4Q365 -9 319 -9Q275 -9 256 4Q237 18 234 38Q230 59 230 81V538H91Q73 538 56 542Q38 545 26 561Q15 577 15 616Q15 654 26 670Q38 686 56 689Q74 692 92 692Z"],"U":[0.675,"M336 -20Q260 -20 202 10Q145 41 106 91Q67 141 48 201Q28 261 28 320V600Q28 623 32 644Q36 665 55 678Q74 692 120 692Q166 692 185 678Q204 665 208 644Q212 623 212 599V320Q212 287 223 251Q234 215 262 190Q289 164 339 164Q377 164 405 184Q433 203 448 238Q464 274 464 321V605Q464 627 468 646Q473 666 492 679Q511 692 556 692Q602 692 620 678Q639 664 643 643Q647 622 647 599V318Q647 258 627 198Q607 139 568 90Q528 40 470 10Q412 -20 336 -20Z"],"V":[0.728,"M366 -8Q333 -8 310 4Q287 17 276 42L39 563Q20 607 30 632Q39 658 85 680Q117 698 140 698Q162 699 178 684Q194 669 206 638L364 249L522 638Q535 669 551 684Q567 699 590 698Q613 697 643 680Q693 656 701 632Q709 607 689 563L452 42Q442 20 418 6Q395 -8 366 -8Z"],"W":[0.947,"M290 -8Q258 -8 240 5Q222 18 214 34Q206 49 204 54L24 570Q9 620 20 644Q30 669 82 686Q116 697 137 696Q158 695 172 679Q186 663 197 629L301 325L383 624Q386 634 394 650Q401 666 419 678Q437 691 471 691Q509 691 528 677Q546 663 553 647Q560 631 563 623L645 323L749 629Q760 662 774 678Q787 695 809 697Q831 699 865 687Q901 674 916 660Q931 645 932 624Q932 603 922 570L743 54Q741 48 734 33Q726 18 708 5Q690 -8 656 -8Q622 -8 603 8Q584 23 576 40Q568 56 567 59L473 367L379 60Q378 55 370 38Q362 22 344 7Q325 -8 290 -8Z"],"X":[0.689,"M641 16Q614 -8 594 -16Q573 -23 554 -14Q535 -4 512 22L42 538Q9 573 8 602Q8 631 47 667Q74 692 94 700Q115 707 134 698Q154 688 176 661L646 144Q680 107 681 80Q682 52 641 16ZM48 16Q8 52 8 80Q9 107 43 144L513 661Q536 688 555 698Q574 707 594 700Q615 692 642 667Q682 631 681 602Q680 573 647 538L177 22Q155 -4 136 -14Q116 -23 96 -16Q75 -8 48 16Z"],"Y":[0.638,"M584 676Q628 646 632 618Q636 591 610 553L411 255V80Q411 58 407 37Q403 16 384 2Q365 -11 319 -11Q273 -11 254 2Q235 16 231 38Q227 59 227 82V255L28 553Q0 592 6 620Q12 648 55 676Q86 697 108 700Q130 704 148 692Q166 679 183 651L316 437L455 651Q474 680 492 692Q509 704 531 700Q553 696 584 676Z"],"Z":[0.598,"M105 -11Q67 -11 40 16Q14 42 14 82Q14 96 17 108Q20 119 27 127L305 512H109Q87 512 65 516Q43 519 28 538Q14 556 14 600Q14 646 28 665Q41 684 62 688Q84 692 106 692H480Q518 692 544 665Q571 638 571 598Q571 584 568 572Q565 561 558 553L280 168H494Q516 168 536 164Q557 160 570 142Q584 123 584 80Q584 35 570 16Q557 -3 536 -7Q515 -11 492 -11Z"],"°":[0.379,"M190 369Q143 369 103 393Q62 417 38 457Q14 497 14 545Q14 595 38 636Q62 676 102 700Q141 724 189 724Q238 724 277 700Q317 676 341 636Q365 596 365 546Q365 497 342 457Q318 417 278 393Q238 369 190 369ZM189 496Q209 496 224 510Q239 525 239 548Q239 570 225 584Q211 597 189 597Q168 597 154 582Q140 568 140 546Q140 524 154 510Q169 496 189 496Z"],"²":[0.423,"M100 192Q74 192 55 202Q36 212 26 230Q15 249 15 274Q15 297 22 316Q30 334 44 350Q57 365 74 377Q100 397 130 413Q159 429 186 445Q212 461 229 480Q246 500 246 525Q246 526 243 533Q240 540 232 547Q224 554 208 554Q189 554 181 544Q173 534 171 524Q169 514 169 513Q169 495 164 478Q159 461 142 450Q124 438 86 438Q50 438 35 451Q20 464 17 482Q14 499 14 513Q14 567 40 612Q66 656 110 682Q153 708 207 708Q262 708 306 682Q349 656 375 612Q401 567 401 512Q401 484 392 460Q384 436 370 416Q357 396 342 380Q326 365 312 354Q297 342 287 335L257 346H354Q367 346 382 342Q397 339 408 323Q419 307 419 268Q419 230 408 214Q398 198 383 195Q368 192 354 192Z"],"³":[0.425,"M209 184Q155 184 110 208Q66 231 40 270Q14 308 14 353Q14 371 24 384Q34 397 53 404Q72 410 97 410Q123 410 136 402Q149 394 155 377Q156 374 161 362Q166 349 178 338Q190 326 212 326Q232 326 242 333Q251 340 254 348Q257 356 257 359Q257 378 251 383Q245 388 217 388Q203 388 190 390Q178 393 171 407Q164 421 164 453Q164 478 172 488Q180 499 192 502Q203 504 214 504Q233 504 240 512Q246 519 246 537Q246 548 236 556Q226 564 210 564Q194 564 187 557Q180 550 177 542Q174 533 171 527Q165 516 154 506Q144 496 118 496Q103 496 89 502Q75 508 58 521Q34 545 34 572Q34 584 45 606Q56 629 78 652Q101 676 135 692Q169 708 215 708Q267 708 309 686Q351 665 376 628Q401 592 401 548Q401 520 392 498Q383 476 365 459Q379 447 390 431Q400 415 406 398Q411 380 411 362Q411 311 385 270Q359 230 314 207Q268 184 209 184Z"]}`),Nunito:JSON.parse(`{"0":[0.6,"M300 -10Q174 -10 107 84Q40 179 40 354Q40 472 70 553Q100 633 158 674Q216 715 300 715Q427 715 494 623Q560 531 560 355Q560 238 530 157Q500 75 442 32Q385 -10 300 -10ZM300 105Q363 105 393 165Q424 226 424 355Q424 485 393 542Q363 600 300 600Q238 600 207 542Q176 485 176 355Q176 226 207 165Q238 105 300 105Z"],"1":[0.6,"M156 0Q128 0 112 16Q96 32 96 59Q96 88 112 102Q128 117 156 117H263V587H330L184 498Q163 486 145 489Q127 492 114 504Q102 517 97 535Q93 552 100 570Q107 589 128 601L266 684Q287 697 308 705Q329 713 348 713Q373 713 389 700Q404 686 404 658V117H501Q530 117 545 102Q561 88 561 59Q561 31 545 15Q530 0 501 0Z"],"2":[0.6,"M136 0Q101 0 85 16Q69 32 69 63Q69 83 79 100Q89 117 107 136L301 343Q346 389 365 426Q384 463 384 501Q384 548 354 572Q324 597 267 597Q236 597 203 588Q171 579 137 558Q117 546 100 549Q83 551 71 564Q59 576 55 594Q51 611 57 629Q64 647 84 659Q128 687 180 701Q233 715 286 715Q363 715 416 692Q469 669 497 624Q524 580 524 516Q524 474 511 434Q497 394 470 353Q442 312 398 267L216 80V117H499Q528 117 544 102Q559 88 559 59Q559 31 544 15Q528 0 499 0Z"],"3":[0.6,"M284 -10Q231 -10 175 3Q119 16 77 41Q54 55 46 73Q37 91 40 109Q44 126 56 139Q68 151 87 154Q106 158 129 146Q169 126 205 117Q242 108 280 108Q322 108 350 119Q379 130 393 152Q408 175 408 206Q408 253 377 275Q345 298 286 298H224Q194 298 178 313Q162 328 162 356Q162 383 178 398Q194 414 224 414H272Q308 414 333 425Q359 436 373 458Q387 479 387 509Q387 552 358 574Q329 597 274 597Q239 597 208 589Q176 581 138 560Q118 549 101 552Q83 555 71 567Q60 580 56 597Q52 614 59 632Q66 649 88 662Q130 688 182 702Q233 715 287 715Q361 715 414 693Q467 670 495 628Q523 586 523 526Q523 485 507 451Q492 416 463 393Q434 369 393 359V371Q465 360 505 312Q544 265 544 194Q544 131 513 85Q481 39 423 14Q365 -10 284 -10Z"],"4":[0.6,"M411 -8Q378 -8 360 10Q341 28 341 62V130H105Q71 130 51 145Q31 160 31 191Q31 209 40 228Q49 248 71 280L337 667Q353 690 372 702Q391 713 416 713Q445 713 463 696Q481 679 481 643V244H524Q555 244 571 230Q587 215 587 187Q587 159 571 145Q555 130 524 130H481V62Q481 28 463 10Q444 -8 411 -8ZM341 244V538H370L146 208V244Z"],"5":[0.6,"M303 -10Q251 -10 197 3Q143 16 97 44Q76 56 68 74Q61 92 64 110Q68 128 80 142Q92 155 110 157Q128 160 150 149Q186 129 223 118Q261 108 301 108Q341 108 369 122Q398 136 413 161Q428 186 428 219Q428 271 396 303Q364 335 308 335Q279 335 251 325Q222 316 194 292Q185 285 169 277Q154 270 137 270Q110 270 96 284Q82 298 82 323V644Q82 673 98 689Q113 705 143 705H468Q498 705 514 690Q530 675 530 647Q530 619 514 604Q498 588 468 588H218V381H183Q209 414 251 432Q293 450 342 450Q410 450 459 421Q509 393 537 342Q565 292 565 225Q565 155 533 102Q501 49 443 19Q384 -10 303 -10Z"],"6":[0.6,"M326 -10Q238 -10 176 31Q113 73 81 151Q49 230 49 341Q49 431 69 500Q90 569 130 617Q170 665 227 690Q284 715 357 715Q400 715 445 703Q489 690 529 665Q547 654 553 637Q559 620 556 603Q552 585 541 573Q530 560 513 556Q495 552 474 564Q441 582 412 589Q383 597 355 597Q299 597 260 571Q222 546 202 495Q183 444 183 368V298H170Q178 347 203 382Q229 417 267 436Q306 455 354 455Q415 455 461 426Q508 396 535 345Q562 294 562 228Q562 159 532 105Q502 51 449 20Q396 -10 326 -10ZM319 101Q352 101 378 116Q403 131 417 159Q431 186 431 222Q431 259 417 286Q403 313 378 329Q352 344 319 344Q285 344 260 329Q235 313 221 286Q206 259 206 222Q206 186 221 159Q235 131 260 116Q285 101 319 101Z"],"7":[0.6,"M173 -8Q147 -8 131 4Q115 16 112 36Q109 57 122 82L418 634V588H104Q75 588 59 603Q43 618 43 646Q43 674 59 690Q75 705 104 705H488Q518 705 537 690Q556 674 556 645Q556 621 549 603Q542 585 531 564L254 38Q242 14 222 3Q203 -8 173 -8Z"],"8":[0.6,"M300 -10Q217 -10 158 13Q99 37 67 82Q35 128 35 191Q35 241 55 280Q76 318 112 342Q148 366 194 372V349Q130 363 92 411Q53 458 53 525Q53 585 83 627Q114 670 169 693Q225 715 300 715Q376 715 432 693Q487 670 518 627Q548 585 548 525Q548 480 530 443Q513 406 481 382Q450 358 409 350V372Q478 362 522 314Q565 265 565 191Q565 128 533 82Q501 37 442 13Q383 -10 300 -10ZM300 99Q367 99 401 125Q435 151 435 201Q435 251 401 277Q367 302 300 302Q234 302 200 277Q165 251 165 201Q165 151 200 125Q234 99 300 99ZM300 412Q337 412 363 423Q389 435 403 457Q417 480 417 510Q417 554 386 580Q355 606 300 606Q245 606 214 580Q184 554 184 510Q184 464 214 438Q245 412 300 412Z"],"9":[0.6,"M243 -10Q201 -10 156 2Q111 15 71 40Q53 51 47 68Q41 85 44 102Q48 120 59 132Q70 145 87 149Q105 153 126 141Q159 123 188 116Q217 108 245 108Q301 108 340 134Q378 159 398 210Q417 262 417 337V407H430Q423 359 397 323Q371 288 333 269Q294 250 246 250Q186 250 139 279Q92 309 65 360Q38 412 38 477Q38 547 68 600Q98 654 151 685Q205 715 274 715Q363 715 425 674Q487 633 519 554Q551 475 551 364Q551 274 531 205Q510 136 470 88Q430 40 373 15Q316 -10 243 -10ZM282 362Q315 362 341 377Q367 393 380 420Q394 448 394 484Q394 520 380 548Q367 575 341 590Q315 605 282 605Q249 605 223 590Q198 575 184 548Q170 520 170 484Q170 448 184 420Q198 393 223 377Q249 362 282 362Z"],".":[0.254,"M128 -5Q91 -5 69 17Q47 40 47 75Q47 110 69 132Q91 154 128 154Q166 154 187 132Q208 110 208 75Q208 40 187 17Q166 -5 128 -5Z"],",":[0.254,"M146 -110Q132 -128 116 -130Q101 -133 89 -124Q77 -115 76 -100Q75 -84 90 -66Q111 -40 119 -14Q126 12 126 32L131 -5Q93 -5 70 17Q47 39 47 75Q47 110 69 132Q90 154 127 154Q165 154 186 129Q208 103 208 56Q208 31 203 5Q198 -22 185 -50Q172 -79 146 -110Z"],"%":[0.95,"M337 11Q327 -9 311 -15Q295 -21 279 -17Q264 -13 253 -2Q242 10 239 27Q237 43 248 63L612 694Q623 713 639 719Q655 726 670 722Q685 718 696 706Q707 694 710 678Q712 661 701 642ZM221 284Q136 284 88 343Q40 401 40 500Q40 567 62 615Q83 663 124 689Q164 715 221 715Q306 715 354 658Q401 600 401 500Q401 434 380 385Q359 337 318 311Q278 284 221 284ZM221 375Q243 375 258 388Q274 402 282 429Q290 457 290 500Q290 565 272 595Q254 625 221 625Q199 625 184 612Q168 599 160 572Q152 544 152 500Q152 434 170 404Q188 375 221 375ZM729 -10Q644 -10 597 48Q549 106 549 206Q549 273 570 321Q592 369 632 395Q673 421 729 421Q815 421 862 363Q910 305 910 206Q910 139 889 91Q867 42 827 16Q786 -10 729 -10ZM729 80Q751 80 767 93Q782 106 790 134Q798 162 798 206Q798 271 780 301Q762 330 729 330Q708 330 692 318Q677 305 669 277Q661 250 661 206Q661 140 679 110Q697 80 729 80Z"],"+":[0.6,"M300 32Q276 32 263 45Q250 59 250 83V239H96Q74 239 61 252Q48 264 48 287Q48 310 61 322Q74 335 96 335H250V486Q250 510 263 523Q276 536 301 536Q325 536 337 523Q350 510 350 486V335H504Q527 335 540 322Q552 310 552 287Q552 264 540 252Q527 239 504 239H350V83Q350 59 337 45Q325 32 300 32Z"],"-":[0.437,"M114 213Q90 213 74 229Q58 245 58 268Q58 292 74 308Q90 323 114 323H324Q347 323 363 308Q378 292 378 268Q378 245 363 229Q347 213 324 213Z"],"−":[0.6,"M96 239Q73 239 60 252Q47 264 47 287Q47 310 60 322Q73 335 96 335H504Q528 335 541 322Q553 310 553 287Q553 264 541 252Q528 239 504 239Z"],"×":[0.6,"M162 81Q144 63 125 64Q106 65 93 79Q80 92 79 111Q78 130 95 148L233 285L93 425Q79 439 77 455Q75 471 82 483Q90 496 102 503Q115 511 131 509Q147 507 161 493L300 353L439 493Q457 510 476 509Q495 508 509 494Q522 481 524 462Q526 444 507 425L367 285L505 148Q519 134 521 118Q523 103 516 90Q508 77 495 70Q483 63 468 65Q452 66 438 81L300 219Z"],"€":[0.6,"M389 -10Q316 -10 258 21Q199 51 161 112Q123 172 108 257L128 229H61Q41 229 27 242Q14 255 14 275Q14 294 27 307Q41 320 61 320H122L103 296Q101 328 101 355Q101 383 104 410L124 386H61Q41 386 27 399Q14 412 14 431Q14 451 27 464Q41 477 61 477H134L108 448Q123 534 161 594Q199 654 258 684Q316 715 389 715Q434 715 478 702Q522 689 558 660Q575 647 580 630Q585 613 581 596Q577 580 566 569Q555 557 538 556Q521 554 501 566Q481 581 454 588Q427 596 399 596Q363 596 333 581Q303 566 283 534Q263 502 252 452L232 477H363Q382 477 396 464Q409 450 409 431Q409 413 396 399Q382 386 363 386H219L244 408Q242 385 242 357Q242 329 244 304L220 320H363Q382 320 396 307Q409 293 409 275Q409 256 396 242Q382 229 363 229H236L252 254Q263 204 283 172Q303 139 333 124Q363 109 399 109Q428 109 453 116Q478 123 502 139Q522 150 539 149Q555 147 566 136Q577 124 581 109Q585 94 580 77Q575 61 560 48Q526 18 480 4Q435 -10 389 -10Z"],"$":[0.6,"M310 -123Q286 -123 271 -107Q255 -91 255 -68V17L280 -6Q211 -4 159 11Q107 27 71 46Q51 58 43 75Q35 93 37 112Q39 130 51 144Q62 158 80 163Q98 167 121 155Q147 140 191 126Q235 112 298 112Q346 112 376 123Q405 134 419 153Q432 173 432 197Q432 217 423 232Q413 247 392 259Q370 270 333 278L226 301Q134 322 89 369Q44 417 44 493Q44 553 73 600Q102 646 155 675Q207 703 277 709L255 694V773Q255 797 271 812Q286 828 310 828Q333 828 349 812Q365 797 365 773V694L342 710Q383 709 433 694Q482 680 519 653Q535 641 542 624Q548 607 544 591Q540 574 529 563Q517 551 499 549Q481 546 458 558Q430 574 396 583Q362 593 314 593Q252 593 218 567Q183 540 183 498Q183 468 204 449Q224 430 275 419L385 394Q481 373 526 327Q571 281 571 206Q571 148 542 103Q513 58 463 31Q412 4 345 -4L365 18V-68Q365 -91 349 -107Q334 -123 310 -123Z"],"£":[0.6,"M93 0Q68 0 51 17Q34 34 34 58Q34 83 51 99Q68 115 93 115H149L123 92V334L148 307H83Q63 307 49 321Q34 334 34 354Q34 375 49 387Q63 400 83 400H148L123 372V493Q123 560 149 610Q176 660 229 688Q283 715 364 715Q414 715 464 702Q514 688 547 665Q566 652 573 635Q580 618 575 601Q571 584 559 573Q547 562 529 560Q511 558 491 570Q462 588 432 595Q402 603 373 603Q317 603 291 575Q264 548 264 499V375L250 400H385Q406 400 420 387Q434 375 434 354Q434 334 420 321Q406 307 385 307H264V115H513Q539 115 555 99Q572 83 572 58Q572 34 555 17Q539 0 513 0Z"],"¥":[0.6,"M300 -8Q266 -8 247 11Q229 30 229 66V156H108Q85 156 71 168Q58 180 58 202Q58 224 71 236Q85 248 108 248H229V313H108Q85 313 71 325Q58 337 58 359Q58 381 71 393Q85 405 108 405H202V383L37 622Q24 641 27 662Q30 683 46 698Q62 713 90 713Q111 713 127 703Q142 693 156 670L315 430H285L444 670Q459 694 475 703Q491 713 513 713Q540 713 557 699Q573 685 575 663Q577 642 562 620L399 383V405H492Q515 405 529 393Q542 381 542 359Q542 337 529 325Q515 313 492 313H371V248H492Q515 248 529 236Q542 224 542 202Q542 180 529 168Q515 156 492 156H371V66Q371 -8 300 -8Z"],"/":[0.322,"M98 -27Q91 -48 77 -57Q63 -67 46 -67Q29 -67 15 -58Q1 -49 -5 -33Q-11 -17 -5 4L224 715Q231 736 245 746Q260 756 276 755Q293 755 307 746Q321 737 327 722Q333 706 327 684Z"],":":[0.254,"M128 -5Q91 -5 69 17Q47 40 47 75Q47 110 69 132Q91 154 128 154Q166 154 187 132Q208 110 208 75Q208 40 187 17Q166 -5 128 -5ZM128 336Q91 336 69 358Q47 381 47 415Q47 451 69 473Q91 495 128 495Q166 495 187 473Q208 451 208 415Q208 381 187 358Q166 336 128 336Z"]," ":[0.275,""],"a":[0.552,"M225 -10Q171 -10 129 10Q87 31 63 66Q40 102 40 146Q40 200 68 232Q96 263 159 277Q221 291 327 291H378V216H327Q271 216 237 210Q203 204 188 191Q173 177 173 153Q173 122 195 103Q216 83 255 83Q286 83 310 97Q334 112 348 137Q362 162 362 195V310Q362 357 341 377Q320 397 270 397Q242 397 209 391Q177 384 140 368Q119 359 103 363Q87 368 79 382Q70 395 70 411Q70 428 80 443Q89 459 110 466Q156 485 198 492Q240 500 275 500Q349 500 397 478Q446 455 469 410Q493 364 493 293V62Q493 28 477 10Q460 -8 429 -8Q398 -8 381 10Q364 28 364 62V105L372 101Q365 67 345 42Q325 17 295 3Q265 -10 225 -10Z"],"b":[0.605,"M354 -10Q293 -10 247 20Q201 50 187 100L198 129V62Q198 28 180 10Q162 -8 130 -8Q97 -8 79 10Q62 28 62 62V644Q62 678 79 696Q97 713 130 713Q163 713 182 696Q200 678 200 644V395H188Q204 442 249 471Q295 500 354 500Q419 500 467 469Q515 438 542 381Q569 325 569 245Q569 167 542 109Q515 52 467 21Q418 -10 354 -10ZM314 94Q349 94 375 110Q401 127 416 161Q430 195 430 245Q430 322 398 359Q366 396 314 396Q279 396 253 380Q227 363 212 330Q198 296 198 245Q198 169 230 132Q262 94 314 94Z"],"c":[0.475,"M294 -10Q216 -10 157 21Q99 53 68 111Q36 169 36 247Q36 306 54 353Q72 400 105 432Q139 465 187 483Q235 500 294 500Q326 500 363 492Q400 484 434 464Q452 454 458 439Q464 424 461 408Q459 392 449 380Q439 368 424 364Q409 361 391 371Q370 382 348 388Q327 394 307 394Q275 394 252 384Q228 374 211 356Q194 337 186 310Q177 282 177 246Q177 176 211 136Q245 96 307 96Q327 96 348 101Q369 107 391 118Q409 128 424 124Q438 120 448 108Q457 96 459 80Q461 64 454 49Q447 34 430 25Q397 6 362 -2Q326 -10 294 -10Z"],"d":[0.605,"M251 -10Q187 -10 139 21Q90 52 63 109Q36 167 36 245Q36 325 63 381Q90 438 138 469Q187 500 251 500Q310 500 356 471Q401 442 416 395H405V644Q405 678 423 696Q441 713 474 713Q507 713 525 696Q543 678 543 644V62Q543 28 526 10Q508 -8 475 -8Q442 -8 424 10Q407 28 407 62V135L418 100Q403 50 357 20Q312 -10 251 -10ZM291 94Q326 94 352 110Q378 127 393 161Q407 195 407 245Q407 322 375 359Q343 396 291 396Q257 396 230 380Q204 363 189 330Q175 296 175 245Q175 169 207 132Q239 94 291 94Z"],"e":[0.545,"M309 -10Q225 -10 163 21Q102 52 69 109Q36 166 36 245Q36 321 68 378Q100 435 156 468Q212 500 284 500Q337 500 379 483Q422 466 452 433Q482 401 498 355Q513 309 513 252Q513 233 501 224Q489 214 466 214H149V289H415L399 275Q399 319 386 348Q374 377 350 392Q326 408 290 408Q251 408 223 389Q195 371 180 337Q166 304 166 256V249Q166 170 202 132Q239 94 312 94Q337 94 369 100Q400 106 428 121Q451 132 468 129Q484 127 494 115Q504 104 506 88Q507 72 499 57Q491 41 472 30Q437 9 393 0Q349 -10 309 -10Z"],"f":[0.373,"M166 -8Q133 -8 115 10Q97 28 97 62V387H56Q30 387 16 400Q2 414 2 438Q2 463 16 477Q30 490 56 490H137L97 453V486Q97 591 150 643Q203 696 304 705L337 708Q359 711 373 701Q387 692 391 677Q396 663 393 647Q390 632 380 621Q370 609 354 608L340 607Q284 603 259 580Q235 556 235 509V473L218 490H313Q339 490 353 477Q367 463 367 438Q367 414 353 400Q339 387 313 387H235V62Q235 -8 166 -8Z"],"g":[0.609,"M294 -190Q239 -190 190 -181Q140 -171 100 -152Q79 -142 71 -127Q63 -112 65 -96Q67 -80 77 -67Q87 -55 102 -50Q117 -45 133 -53Q177 -74 216 -80Q255 -86 282 -86Q348 -86 380 -56Q413 -25 413 37V120H422Q407 71 360 42Q313 12 254 12Q188 12 139 43Q90 73 63 128Q36 183 36 256Q36 312 51 356Q67 401 96 433Q124 465 165 483Q205 500 254 500Q315 500 361 471Q407 441 421 393L411 364V429Q411 463 429 480Q447 498 479 498Q512 498 530 480Q548 463 548 429V53Q548 -68 482 -129Q417 -190 294 -190ZM293 116Q330 116 356 133Q383 150 397 181Q412 213 412 256Q412 322 380 359Q348 396 293 396Q257 396 230 379Q204 362 189 331Q175 300 175 256Q175 191 207 154Q239 116 293 116Z"],"h":[0.59,"M130 -8Q97 -8 79 10Q62 28 62 62V644Q62 678 79 696Q97 713 130 713Q163 713 182 696Q200 678 200 644V395H185Q208 446 254 473Q300 500 358 500Q417 500 455 478Q493 456 512 410Q531 365 531 296V62Q531 28 514 10Q496 -8 463 -8Q430 -8 411 10Q393 28 393 62V290Q393 344 373 368Q353 393 312 393Q261 393 230 360Q200 328 200 275V62Q200 -8 130 -8Z"],"i":[0.261,"M130 -7Q97 -7 79 12Q62 32 62 68V422Q62 459 79 478Q97 497 130 497Q163 497 182 478Q200 459 200 422V68Q200 32 182 12Q164 -7 130 -7ZM130 585Q92 585 71 603Q50 622 50 656Q50 690 71 708Q92 726 130 726Q169 726 190 708Q210 690 210 656Q210 622 190 603Q169 585 130 585Z"],"j":[0.266,"M9 -189Q-15 -190 -30 -181Q-45 -171 -51 -157Q-57 -143 -54 -128Q-52 -113 -42 -102Q-31 -90 -14 -89Q28 -86 47 -66Q66 -46 66 -5V429Q66 463 84 480Q102 498 135 498Q169 498 186 480Q204 463 204 429V8Q204 -57 183 -99Q162 -141 119 -163Q76 -184 9 -189ZM134 585Q96 585 75 603Q54 622 54 656Q54 690 75 708Q96 726 134 726Q173 726 194 708Q215 690 215 656Q215 622 194 603Q173 585 134 585Z"],"k":[0.547,"M130 -8Q97 -8 79 10Q62 28 62 62V644Q62 678 79 696Q97 713 130 713Q163 713 182 696Q200 678 200 644V284H202L356 452Q377 474 394 486Q411 498 439 498Q468 498 483 483Q498 469 498 448Q499 427 480 406L316 229V283L496 82Q515 61 513 40Q511 19 494 5Q478 -8 452 -8Q421 -8 403 4Q385 15 364 40L202 215H200V62Q200 -8 130 -8Z"],"l":[0.326,"M234 -10Q147 -10 105 38Q62 87 62 182V644Q62 678 79 696Q97 713 130 713Q163 713 182 696Q200 678 200 644V188Q200 144 218 123Q236 102 269 102Q277 102 284 103Q291 104 299 105Q313 106 319 96Q325 86 325 54Q325 27 314 12Q303 -3 279 -7Q269 -8 257 -9Q245 -10 234 -10Z"],"m":[0.883,"M132 -8Q99 -8 81 10Q64 28 64 62V429Q64 463 81 480Q99 498 131 498Q163 498 181 480Q198 463 198 429V360L187 395Q208 443 249 472Q291 500 349 500Q407 500 445 473Q483 445 499 388H485Q505 440 551 470Q597 500 656 500Q713 500 749 478Q786 456 804 410Q822 365 822 296V62Q822 28 804 10Q786 -8 753 -8Q720 -8 702 10Q684 28 684 62V291Q684 344 667 368Q650 393 609 393Q563 393 538 360Q512 328 512 270V62Q512 28 494 10Q476 -8 443 -8Q410 -8 392 10Q374 28 374 62V291Q374 344 356 368Q339 393 300 393Q254 393 228 360Q202 328 202 270V62Q202 -8 132 -8Z"],"n":[0.59,"M130 -8Q97 -8 79 10Q62 28 62 62V429Q62 463 79 480Q97 498 129 498Q161 498 179 480Q196 463 196 429V366L185 395Q208 446 254 473Q300 500 358 500Q417 500 455 478Q493 456 512 410Q531 365 531 296V62Q531 28 514 10Q496 -8 463 -8Q430 -8 411 10Q393 28 393 62V290Q393 344 373 368Q353 393 312 393Q261 393 230 360Q200 328 200 275V62Q200 -8 130 -8Z"],"o":[0.582,"M291 -10Q214 -10 156 21Q99 52 68 109Q36 167 36 245Q36 304 54 351Q72 398 105 432Q139 465 186 483Q233 500 291 500Q369 500 426 469Q483 438 515 381Q546 324 546 245Q546 186 529 139Q511 92 477 58Q443 25 396 7Q349 -10 291 -10ZM291 94Q326 94 352 110Q378 127 393 161Q407 195 407 245Q407 322 375 359Q343 396 291 396Q257 396 230 380Q204 363 189 330Q175 296 175 245Q175 169 207 132Q239 94 291 94Z"],"p":[0.605,"M130 -188Q97 -188 79 -171Q62 -153 62 -119V429Q62 463 79 480Q97 498 129 498Q162 498 180 480Q198 463 198 429V356L187 390Q201 440 247 470Q293 500 354 500Q418 500 467 469Q515 438 542 381Q569 325 569 245Q569 167 542 109Q515 52 467 21Q419 -10 354 -10Q295 -10 249 19Q204 49 188 96H200V-119Q200 -153 182 -171Q163 -188 130 -188ZM314 94Q349 94 375 110Q401 127 416 161Q430 195 430 245Q430 322 398 359Q366 396 314 396Q279 396 253 380Q227 363 212 330Q198 296 198 245Q198 169 230 132Q262 94 314 94Z"],"q":[0.605,"M474 -188Q441 -188 423 -171Q405 -153 405 -119V96H416Q401 49 356 19Q310 -10 251 -10Q187 -10 138 21Q90 52 63 109Q36 167 36 245Q36 325 63 381Q90 438 139 469Q187 500 251 500Q312 500 357 470Q403 440 418 390L407 356V429Q407 463 424 480Q442 498 475 498Q508 498 526 480Q543 463 543 429V-119Q543 -153 525 -171Q507 -188 474 -188ZM291 94Q326 94 352 110Q378 127 393 161Q407 195 407 245Q407 322 375 359Q343 396 291 396Q257 396 230 380Q204 363 189 330Q175 296 175 245Q175 169 207 132Q239 94 291 94Z"],"r":[0.402,"M132 -8Q98 -8 80 10Q62 28 62 62V429Q62 463 79 480Q97 498 129 498Q161 498 179 480Q196 463 196 429V371H186Q199 431 240 463Q282 495 348 500Q371 502 384 488Q397 475 399 445Q400 418 387 401Q373 384 342 381L320 379Q261 373 231 343Q202 313 202 259V62Q202 28 184 10Q167 -8 132 -8Z"],"s":[0.49,"M245 -10Q202 -10 154 -2Q107 7 69 27Q51 37 43 52Q36 66 37 81Q38 96 47 107Q56 118 71 122Q85 126 103 118Q143 100 178 93Q213 86 246 86Q291 86 313 101Q335 116 335 140Q335 161 320 173Q306 184 278 189L175 208Q113 220 80 254Q48 287 48 341Q48 390 75 426Q102 461 150 481Q198 500 261 500Q305 500 343 491Q381 482 417 463Q434 455 440 441Q446 427 444 412Q441 397 431 386Q422 374 407 371Q393 368 374 376Q343 391 315 398Q287 404 262 404Q215 404 193 389Q171 373 171 348Q171 329 184 316Q197 304 224 299L326 280Q391 269 425 236Q458 204 458 149Q458 74 400 32Q342 -10 245 -10Z"],"t":[0.394,"M294 -10Q227 -10 182 12Q137 34 115 78Q94 121 94 186V387H46Q20 387 6 400Q-8 414 -8 438Q-8 463 6 477Q20 490 46 490H94V574Q94 608 112 626Q130 643 163 643Q196 643 214 626Q232 608 232 574V490H332Q358 490 372 477Q386 463 386 438Q386 414 372 400Q358 387 332 387H232V193Q232 147 252 125Q272 103 317 103Q333 103 346 106Q359 109 369 109Q382 110 391 101Q399 92 399 64Q399 41 392 25Q385 8 367 1Q353 -3 332 -7Q310 -10 294 -10Z"],"u":[0.584,"M240 -10Q179 -10 138 12Q98 35 79 81Q59 126 59 194V429Q59 463 77 481Q94 498 127 498Q161 498 179 481Q197 463 197 429V192Q197 144 216 120Q236 97 278 97Q325 97 355 130Q385 162 385 215V429Q385 463 402 481Q420 498 453 498Q486 498 504 481Q523 463 523 429V62Q523 -8 455 -8Q423 -8 406 10Q388 28 388 62V134L402 99Q381 46 339 18Q298 -10 240 -10Z"],"v":[0.531,"M265 -8Q237 -8 217 6Q197 20 184 49L29 408Q19 432 22 452Q25 473 42 486Q59 498 89 498Q114 498 129 487Q145 475 157 443L284 125H253L384 444Q396 475 412 486Q428 498 455 498Q479 498 493 486Q508 473 511 453Q514 432 503 408L345 49Q333 20 313 6Q293 -8 265 -8Z"],"w":[0.857,"M257 -8Q230 -8 210 5Q190 19 178 48L35 408Q25 433 29 454Q33 474 49 486Q65 498 93 498Q117 498 133 487Q148 475 160 443L275 130H252L371 453Q380 477 394 487Q409 498 432 498Q456 498 470 487Q485 476 493 453L610 130H590L706 447Q717 476 734 487Q751 498 772 498Q798 498 812 485Q827 472 829 452Q831 431 821 407L679 48Q668 20 648 6Q628 -8 601 -8Q573 -8 553 6Q533 20 522 48L396 377H457L335 49Q324 20 305 6Q285 -8 257 -8Z"],"x":[0.552,"M104 -6Q80 -6 64 8Q48 22 48 44Q47 66 66 90L224 285V221L76 403Q57 427 58 448Q58 470 74 484Q90 498 115 498Q140 498 157 489Q174 481 188 462L301 316H253L367 462Q382 481 399 489Q415 498 439 498Q465 498 480 484Q496 469 496 448Q497 426 477 402L330 221V283L489 90Q508 67 507 45Q506 23 491 9Q475 -6 449 -6Q425 -6 408 3Q392 11 377 30L253 187H300L177 30Q162 12 146 3Q130 -6 104 -6Z"],"y":[0.53,"M190 -188Q166 -188 151 -176Q136 -163 133 -142Q130 -122 140 -99L208 51V-6L28 408Q18 432 22 452Q25 473 42 486Q59 498 89 498Q114 498 129 487Q145 475 157 443L284 125H253L383 444Q395 475 411 486Q428 498 455 498Q479 498 493 486Q507 473 511 453Q514 432 503 408L264 -136Q250 -166 233 -177Q217 -188 190 -188Z"],"z":[0.477,"M98 0Q77 0 63 11Q50 21 45 38Q41 54 46 73Q50 92 66 110L318 419V387H92Q66 387 53 400Q39 414 39 438Q39 463 53 477Q66 490 92 490H384Q408 490 423 479Q439 469 444 452Q449 436 444 417Q440 398 424 382L167 67V103H408Q460 103 460 52Q460 27 447 14Q433 0 408 0Z"],"A":[0.749,"M87 -8Q61 -8 45 4Q29 16 26 36Q22 56 33 81L294 654Q308 686 328 699Q349 713 375 713Q401 713 421 699Q441 686 456 654L717 81Q729 56 726 35Q722 15 707 3Q691 -8 666 -8Q636 -8 619 6Q602 21 588 52L526 197L584 158H164L223 197L161 52Q147 20 132 6Q116 -8 87 -8ZM373 553 239 234 213 270H536L510 234L375 553Z"],"B":[0.691,"M149 0Q112 0 93 19Q74 38 74 75V630Q74 667 93 686Q112 705 149 705H390Q464 705 516 683Q569 661 596 620Q624 579 624 522Q624 459 587 415Q551 371 488 355V371Q561 359 602 314Q642 269 642 198Q642 104 578 52Q514 0 400 0ZM210 106H382Q446 106 476 131Q506 156 506 205Q506 256 476 280Q446 304 382 304H210ZM210 411H365Q427 411 457 434Q488 458 488 505Q488 552 457 575Q427 599 365 599H210Z"],"C":[0.682,"M409 -10Q297 -10 217 34Q137 79 95 161Q52 242 52 353Q52 436 76 502Q101 569 147 617Q192 664 259 690Q325 715 409 715Q462 715 514 702Q566 689 605 664Q628 651 636 631Q644 611 640 592Q636 573 623 560Q611 546 591 543Q572 540 549 554Q518 573 484 581Q449 590 413 590Q345 590 297 562Q250 535 226 482Q202 430 202 353Q202 277 226 224Q250 170 297 143Q345 115 413 115Q449 115 484 124Q519 133 551 151Q575 164 594 162Q613 159 626 146Q638 134 642 115Q646 97 639 78Q632 59 612 46Q573 19 519 4Q464 -10 409 -10Z"],"D":[0.768,"M149 0Q112 0 93 19Q74 38 74 75V630Q74 667 93 686Q112 705 149 705H343Q522 705 619 614Q717 523 717 353Q717 268 692 203Q667 137 619 92Q571 47 502 24Q433 0 343 0ZM215 117H334Q394 117 438 131Q481 146 511 175Q540 205 555 249Q569 294 569 353Q569 472 510 530Q452 588 334 588H215Z"],"E":[0.601,"M149 0Q112 0 93 19Q74 38 74 75V630Q74 667 93 686Q112 705 149 705H501Q529 705 544 691Q558 676 558 650Q558 623 544 608Q529 593 501 593H210V414H479Q508 414 522 400Q536 385 536 358Q536 331 522 316Q508 302 479 302H210V112H501Q529 112 544 97Q558 83 558 56Q558 29 544 14Q529 0 501 0Z"],"F":[0.566,"M146 -8Q112 -8 93 11Q74 30 74 66V630Q74 667 93 686Q112 705 149 705H494Q522 705 536 691Q551 676 551 650Q551 623 536 608Q522 593 494 593H215V408H473Q500 408 515 394Q529 380 529 353Q529 326 515 311Q500 297 473 297H215V66Q215 -8 146 -8Z"],"G":[0.739,"M418 -10Q300 -10 218 34Q137 78 95 159Q52 240 52 351Q52 435 77 502Q102 569 149 616Q197 664 265 690Q333 715 420 715Q475 715 530 703Q585 690 636 660Q655 648 661 631Q668 614 664 595Q660 577 648 563Q637 550 618 546Q600 542 578 553Q542 573 504 583Q466 592 420 592Q348 592 299 564Q249 536 225 482Q200 428 200 351Q200 233 257 172Q314 110 425 110Q463 110 502 118Q542 126 580 139L553 79V282H453Q426 282 411 296Q396 309 396 334Q396 359 411 372Q426 385 453 385H614Q641 385 656 370Q671 356 671 328V90Q671 66 661 50Q652 34 631 26Q586 10 529 0Q473 -10 418 -10Z"],"H":[0.776,"M145 -8Q110 -8 92 11Q74 30 74 65V640Q74 676 92 695Q110 713 145 713Q179 713 197 695Q215 676 215 640V416H561V640Q561 676 579 695Q597 713 632 713Q666 713 684 695Q702 676 702 640V65Q702 30 684 11Q666 -8 632 -8Q597 -8 579 11Q561 30 561 65V299H215V65Q215 30 198 11Q180 -8 145 -8Z"],"I":[0.289,"M145 -8Q110 -8 92 11Q74 30 74 65V640Q74 676 92 695Q110 713 145 713Q179 713 197 695Q215 676 215 640V65Q215 30 198 11Q180 -8 145 -8Z"],"J":[0.363,"M51 -7Q21 -8 3 9Q-14 27 -14 54Q-14 75 -2 91Q11 107 34 108L64 110Q106 113 127 135Q148 157 148 201V641Q148 677 167 695Q185 713 219 713Q253 713 272 695Q290 677 290 641V202Q290 138 267 93Q244 48 198 24Q153 -1 86 -5Z"],"K":[0.677,"M145 -8Q110 -8 92 11Q74 30 74 64V641Q74 677 92 695Q110 713 145 713Q179 713 197 695Q215 677 215 641V395H217L494 678Q510 696 528 704Q545 713 567 713Q599 713 613 697Q627 680 625 658Q622 636 604 617L325 336L325 398L618 94Q640 72 641 48Q642 24 626 8Q610 -8 579 -8Q552 -8 536 3Q520 14 500 34L217 324H215V64Q215 30 198 11Q180 -8 145 -8Z"],"L":[0.568,"M146 0Q111 0 93 19Q74 38 74 73V636Q74 671 92 689Q110 708 145 708Q179 708 197 689Q215 671 215 636V120H494Q524 120 540 104Q556 89 556 60Q556 32 540 16Q524 0 494 0Z"],"M":[0.872,"M140 -8Q109 -8 92 9Q76 27 76 58V647Q76 679 94 696Q111 713 143 713Q170 713 186 703Q202 692 215 667L454 228H422L661 667Q674 692 690 703Q705 713 733 713Q764 713 780 696Q797 679 797 647V58Q797 27 781 9Q765 -8 733 -8Q702 -8 685 9Q669 27 669 58V492H690L492 134Q481 115 469 107Q457 98 437 98Q416 98 403 107Q390 116 380 134L180 492H204V58Q204 27 188 9Q172 -8 140 -8Z"],"N":[0.75,"M140 -8Q108 -8 91 9Q74 27 74 60V643Q74 677 91 695Q108 713 136 713Q161 713 174 704Q187 694 205 673L571 200H545V646Q545 678 562 696Q579 713 611 713Q643 713 660 696Q676 678 676 646V57Q676 27 661 9Q646 -8 619 -8Q593 -8 578 2Q563 11 546 33L180 506H206V60Q206 27 189 9Q172 -8 140 -8Z"],"O":[0.79,"M396 -10Q293 -10 215 35Q137 80 95 162Q52 243 52 353Q52 436 76 502Q101 569 146 617Q191 664 255 690Q318 715 396 715Q500 715 577 671Q654 626 697 545Q739 464 739 354Q739 271 715 204Q691 137 645 89Q600 41 537 15Q473 -10 396 -10ZM396 110Q458 110 501 139Q545 168 568 223Q591 277 591 353Q591 468 540 531Q489 595 396 595Q335 595 291 566Q247 538 223 484Q200 430 200 353Q200 239 252 175Q303 110 396 110Z"],"P":[0.658,"M145 -8Q110 -8 92 11Q74 30 74 64V633Q74 668 93 687Q111 705 146 705H388Q505 705 568 646Q632 587 632 482Q632 377 568 318Q505 259 388 259H215V64Q215 30 198 11Q180 -8 145 -8ZM215 370H365Q429 370 462 398Q496 427 496 482Q496 538 462 566Q429 594 365 594H215Z"],"Q":[0.79,"M673 -107Q688 -131 685 -151Q681 -170 667 -184Q652 -197 632 -201Q611 -205 590 -197Q569 -189 555 -166L485 -53Q472 -32 450 -21Q427 -10 395 -10L503 32Q550 32 578 15Q607 -1 632 -41ZM396 -10Q293 -10 215 35Q137 80 95 162Q52 243 52 353Q52 436 76 502Q101 569 146 617Q191 664 255 690Q318 715 396 715Q500 715 577 671Q654 626 697 545Q739 464 739 354Q739 271 715 204Q691 137 645 89Q600 41 537 15Q473 -10 396 -10ZM396 110Q458 110 501 139Q545 168 568 223Q591 277 591 353Q591 468 540 531Q489 595 396 595Q335 595 291 566Q247 538 223 484Q200 430 200 353Q200 239 252 175Q303 110 396 110Z"],"R":[0.691,"M145 -8Q110 -8 92 11Q74 30 74 64V633Q74 668 93 687Q111 705 146 705H388Q505 705 568 649Q632 592 632 492Q632 426 603 378Q575 331 520 306Q466 280 388 280L397 296H433Q475 296 506 276Q537 256 560 213L629 86Q642 63 641 41Q640 19 624 5Q609 -8 578 -8Q549 -8 530 4Q511 17 496 43L398 225Q381 256 358 267Q335 277 301 277H215V64Q215 30 198 11Q180 -8 145 -8ZM215 381H363Q428 381 462 408Q496 434 496 488Q496 541 462 567Q428 594 363 594H215Z"],"S":[0.636,"M322 -10Q279 -10 235 -4Q191 2 152 15Q113 28 82 47Q61 59 54 77Q46 95 48 114Q51 132 62 146Q73 160 91 164Q109 168 130 155Q173 131 222 120Q270 108 322 108Q397 108 431 133Q465 157 465 195Q465 227 441 246Q417 264 359 276L247 300Q152 320 105 368Q59 416 59 494Q59 544 79 585Q99 625 137 655Q174 684 225 700Q277 715 339 715Q397 715 451 701Q505 687 547 659Q565 648 571 631Q578 614 575 596Q572 579 561 567Q549 554 531 552Q513 549 490 561Q455 580 417 588Q380 597 338 597Q294 597 263 585Q232 573 215 551Q199 530 199 500Q199 468 221 448Q243 428 299 417L409 393Q508 372 556 327Q605 281 605 205Q605 157 585 117Q565 77 528 49Q491 20 439 5Q387 -10 322 -10Z"],"T":[0.627,"M314 -8Q280 -8 261 11Q243 30 243 64V588H57Q29 588 13 603Q-3 619 -3 647Q-3 675 13 690Q29 705 57 705H570Q599 705 615 690Q630 675 630 647Q630 619 615 603Q599 588 570 588H385V64Q385 30 367 11Q349 -8 314 -8Z"],"U":[0.741,"M371 -10Q297 -10 241 9Q185 28 146 66Q107 104 88 160Q69 217 69 292V641Q69 678 87 695Q105 713 140 713Q174 713 192 695Q210 678 210 641V292Q210 201 252 156Q293 110 371 110Q450 110 491 156Q531 201 531 292V641Q531 678 550 695Q568 713 602 713Q635 713 653 695Q672 678 672 641V292Q672 192 638 125Q604 57 537 23Q470 -10 371 -10Z"],"V":[0.72,"M361 -8Q331 -8 312 5Q293 19 281 46L24 619Q12 647 17 668Q23 689 40 701Q58 713 82 713Q114 713 130 699Q146 686 157 658L386 128H340L568 659Q580 686 597 700Q613 713 643 713Q667 713 683 701Q699 689 704 668Q708 647 696 619L439 46Q427 19 409 5Q391 -8 361 -8Z"],"W":[1.117,"M328 -8Q299 -8 281 6Q263 20 252 50L46 629Q34 665 51 689Q68 713 109 713Q139 713 155 700Q172 686 182 656L354 144H312L493 656Q504 685 521 699Q537 713 563 713Q590 713 605 699Q621 685 631 655L805 144H769L945 656Q955 685 971 699Q987 713 1016 713Q1052 713 1068 689Q1085 665 1072 629L865 49Q854 20 836 6Q819 -8 789 -8Q760 -8 742 6Q724 20 714 50L548 522H571L403 49Q392 20 375 6Q358 -8 328 -8Z"],"X":[0.678,"M108 -8Q80 -8 63 7Q45 21 42 44Q39 67 57 90L282 389V327L67 614Q49 638 52 661Q54 684 72 698Q89 713 116 713Q138 713 155 703Q173 692 190 668L362 430H317L489 668Q506 692 523 703Q540 713 563 713Q591 713 609 699Q626 684 629 662Q631 639 612 614L397 327V389L621 90Q639 67 637 44Q634 21 617 7Q599 -8 571 -8Q549 -8 532 3Q515 14 497 38L315 286H363L183 38Q165 14 148 3Q130 -8 108 -8Z"],"Y":[0.625,"M312 -8Q278 -8 260 11Q241 30 241 66V362L271 279L33 616Q19 636 21 659Q22 681 39 697Q55 713 86 713Q108 713 126 702Q144 691 160 668L329 426H299L470 668Q487 692 504 703Q520 713 544 713Q573 713 589 698Q605 683 606 661Q607 639 591 615L354 279L383 362V66Q383 -8 312 -8Z"],"Z":[0.61,"M112 0Q84 0 67 11Q50 23 44 42Q38 61 44 85Q50 109 69 134L442 631V587H101Q70 587 54 603Q38 618 38 647Q38 675 54 690Q70 705 101 705H509Q536 705 553 694Q571 682 577 664Q583 645 577 620Q571 596 552 571L179 75V118H535Q566 118 581 103Q597 88 597 59Q597 31 581 15Q566 0 535 0Z"],"°":[0.381,"M191 402Q145 402 109 423Q73 444 52 479Q32 515 32 559Q32 604 52 639Q73 674 109 694Q145 715 191 715Q237 715 273 695Q308 675 329 639Q350 604 350 559Q350 515 329 479Q308 443 273 423Q237 402 191 402ZM191 478Q225 478 246 501Q267 525 267 559Q267 593 246 616Q225 639 191 639Q158 639 136 616Q114 593 114 559Q114 525 136 501Q158 478 191 478Z"],"²":[0.38,"M94 282Q72 282 58 296Q43 309 43 332Q43 349 51 362Q58 375 71 387L167 487Q191 512 201 531Q211 551 211 571Q211 594 197 606Q184 619 156 619Q140 619 124 614Q107 609 93 601Q73 591 58 597Q43 603 36 618Q29 633 34 650Q39 667 59 678Q84 693 117 701Q150 709 183 709Q228 709 260 694Q293 679 311 651Q329 624 329 587Q329 554 314 523Q298 492 262 456L172 364V373H308Q355 373 355 328Q355 306 343 294Q331 282 308 282Z"],"³":[0.38,"M185 277Q146 277 112 285Q79 293 52 308Q33 318 28 335Q23 352 30 367Q37 383 53 388Q68 394 90 383Q110 374 130 370Q150 365 171 365Q203 365 221 378Q239 390 239 413Q239 434 223 442Q208 450 180 450H136Q113 450 101 462Q89 474 89 495Q89 516 101 527Q113 539 136 539H167Q196 539 211 549Q226 558 226 579Q226 597 211 609Q195 620 164 620Q148 620 131 616Q113 612 97 605Q76 594 59 599Q43 605 36 620Q29 634 34 651Q38 667 58 678Q85 694 118 701Q151 709 185 709Q253 709 293 679Q333 649 333 598Q333 557 306 528Q279 500 240 493V505Q288 502 317 474Q345 447 345 399Q345 361 324 334Q303 306 268 292Q232 277 185 277Z"]}`),Quicksand:JSON.parse(`{"0":[0.614,"M307 -10Q221 -10 162 36Q102 81 71 162Q40 244 40 350Q40 457 71 538Q102 619 162 664Q221 710 307 710Q393 710 452 664Q512 619 543 538Q574 457 574 350Q574 244 543 162Q512 81 452 36Q393 -10 307 -10ZM307 110Q349 110 380 136Q410 163 427 216Q444 270 444 350Q444 431 427 484Q410 537 380 564Q349 590 307 590Q266 590 235 564Q204 537 187 484Q170 431 170 350Q170 270 187 216Q204 163 235 136Q266 110 307 110Z"],"1":[0.389,"M238 0Q210 0 192 18Q174 35 174 61V565L188 543L115 489Q101 478 80 478Q56 478 38 496Q20 514 20 539Q20 571 51 591L195 687Q205 694 218 697Q230 700 241 700Q270 700 287 682Q304 665 304 639V61Q304 35 286 18Q267 0 238 0Z"],"2":[0.569,"M458 110Q482 110 498 94Q514 78 514 54Q514 31 498 16Q482 0 458 0H118Q92 0 77 16Q62 32 62 57Q62 82 80 101L298 334Q335 374 356 416Q378 458 378 489Q378 539 349 570Q320 600 272 600Q253 600 233 591Q213 582 194 566Q176 550 160 529Q148 513 136 509Q124 505 114 505Q92 505 74 522Q55 538 55 560Q55 577 66 593Q78 609 95 626Q120 651 151 670Q182 689 215 700Q248 710 279 710Q346 710 396 684Q445 657 472 608Q499 560 499 494Q499 439 466 372Q434 304 379 245L244 101L233 110Z"],"3":[0.537,"M112 141Q121 141 132 138Q142 135 155 126Q172 113 196 103Q219 93 250 93Q281 93 308 108Q336 124 354 152Q372 181 372 221Q372 259 356 284Q341 309 316 322Q290 335 261 335Q239 335 224 331Q210 327 196 322Q183 318 165 318Q142 318 130 334Q117 350 117 372Q117 386 122 397Q128 408 139 421L315 608L342 585H96Q72 585 56 601Q40 617 40 641Q40 664 56 680Q72 695 96 695H402Q433 695 448 678Q464 661 464 635Q464 622 457 610Q450 597 440 587L263 397L236 431Q247 436 266 440Q286 444 299 444Q358 444 402 414Q445 383 468 334Q492 286 492 230Q492 156 459 102Q426 48 366 19Q306 -10 226 -10Q189 -10 153 -1Q117 8 91 23Q69 35 62 50Q54 64 54 77Q54 100 70 120Q87 141 112 141Z"],"4":[0.588,"M389 0Q364 0 347 18Q330 35 330 61V531L351 526L158 287L153 300H507Q531 300 547 284Q563 268 563 244Q563 221 547 206Q531 190 507 190H70Q49 190 30 207Q10 224 10 249Q10 271 25 289L341 676Q349 687 362 694Q375 700 391 700Q417 700 434 682Q450 665 450 639V61Q450 35 432 18Q415 0 389 0Z"],"5":[0.576,"M241 -10Q204 -10 162 2Q120 13 93 35Q80 46 72 64Q65 81 65 97Q65 114 80 129Q94 144 121 144Q139 144 166 125Q182 115 201 107Q220 99 240 99Q288 99 323 116Q358 134 377 165Q396 196 396 238Q396 276 378 303Q361 330 332 345Q304 360 271 360Q240 360 217 350Q194 340 175 330Q156 319 137 319Q104 319 88 334Q72 348 68 368Q64 388 66 404L97 647Q101 668 118 682Q134 695 157 695H446Q470 695 486 679Q502 663 502 639Q502 616 486 600Q470 585 446 585H188L199 594L172 391L159 429Q165 439 185 448Q205 457 231 464Q257 470 282 470Q349 470 402 440Q455 409 486 356Q516 304 516 238Q516 163 482 107Q448 51 386 20Q325 -10 241 -10Z"],"6":[0.553,"M285 -10Q231 -10 188 12Q144 35 114 74Q83 113 66 162Q50 211 50 263Q50 297 58 345Q65 393 84 446Q103 499 137 549Q171 599 224 639Q276 679 352 700Q364 703 375 703Q398 703 416 691Q435 679 435 647Q435 625 420 608Q406 592 382 585Q348 575 314 556Q281 536 252 508Q224 480 204 444Q183 409 174 368L147 369Q161 386 182 406Q202 425 232 440Q261 454 301 454Q340 454 378 436Q417 418 448 386Q480 355 499 312Q518 270 518 222Q518 158 486 105Q455 52 402 21Q350 -10 285 -10ZM285 100Q317 100 342 116Q368 132 383 160Q398 188 398 222Q398 257 383 284Q368 312 342 328Q317 344 285 344Q253 344 228 328Q202 312 187 284Q172 257 172 222Q172 188 187 160Q202 132 228 116Q253 100 285 100Z"],"7":[0.549,"M200 -5Q175 -5 156 12Q138 28 138 53Q138 67 144 80L389 611L400 584H111Q87 584 71 600Q55 616 55 640Q55 663 71 678Q87 694 111 694H459Q485 694 504 678Q524 661 524 635Q524 622 518 608L255 33Q248 15 232 5Q217 -5 200 -5Z"],"8":[0.548,"M386 355 384 378Q422 361 450 334Q478 307 493 275Q508 243 508 209Q508 152 476 104Q445 57 392 28Q339 0 274 0Q209 0 156 28Q103 57 72 104Q40 152 40 209Q40 255 60 288Q79 322 108 345Q138 368 167 383L159 355Q134 365 110 384Q87 402 72 431Q57 460 57 499Q57 555 86 600Q115 646 164 673Q214 700 274 700Q335 700 384 673Q432 646 461 600Q490 555 490 499Q490 456 473 427Q456 398 432 381Q408 364 386 355ZM177 497Q177 470 190 449Q202 428 224 416Q246 403 274 403Q302 403 324 416Q345 428 358 449Q370 470 370 497Q370 537 342 564Q315 590 274 590Q232 590 204 564Q177 537 177 497ZM274 110Q322 110 355 140Q388 169 388 211Q388 240 373 263Q358 286 332 300Q306 313 274 313Q242 313 216 300Q190 286 175 263Q160 240 160 211Q160 169 193 140Q226 110 274 110Z"],"9":[0.568,"M283 713Q337 713 380 690Q424 668 454 629Q485 590 502 542Q518 493 518 440Q518 406 510 357Q503 308 484 254Q465 199 431 148Q397 96 344 55Q292 14 216 -7Q204 -10 193 -10Q170 -10 152 2Q133 15 133 46Q133 69 148 85Q162 101 186 108Q232 122 276 154Q319 187 351 234Q383 280 394 335L421 334Q408 318 388 298Q367 278 338 264Q308 249 267 249Q201 249 152 278Q104 306 77 358Q50 411 50 481Q50 544 82 597Q113 650 166 682Q219 713 283 713ZM283 603Q251 603 226 586Q200 570 185 542Q170 515 170 481Q170 444 184 416Q198 389 224 374Q249 359 283 359Q315 359 340 375Q366 391 381 419Q396 447 396 481Q396 516 381 544Q366 571 340 587Q315 603 283 603Z"],".":[0.249,"M118 1Q89 1 74 16Q58 32 58 61V78Q58 107 74 122Q89 138 118 138H131Q160 138 176 122Q191 107 191 78V61Q191 32 176 16Q160 1 131 1Z"],",":[0.275,"M217 8Q217 -25 198 -58Q180 -92 150 -114Q121 -137 88 -137Q77 -137 64 -128Q52 -119 52 -97Q52 -74 66 -70Q81 -65 91 -60Q104 -53 112 -44Q119 -34 119 -20Q119 -9 108 0Q98 8 81 8Q75 8 67 6Q59 5 53 1Q43 6 36 14Q28 21 28 38Q28 69 56 92Q85 114 123 114Q166 114 192 85Q217 56 217 8Z"],"%":[0.816,"M194 320Q146 320 109 346Q72 372 51 416Q30 460 30 514Q30 569 51 613Q72 657 109 683Q146 709 194 709Q243 709 280 683Q316 657 336 613Q357 569 357 514Q357 460 335 416Q313 372 276 346Q240 320 194 320ZM194 409Q224 409 240 439Q257 469 257 514Q257 559 241 589Q225 619 194 619Q164 619 147 589Q130 559 130 514Q130 469 146 439Q163 409 194 409ZM623 -10Q577 -10 540 16Q503 42 481 86Q459 130 459 184Q459 239 480 283Q501 327 538 353Q575 379 623 379Q672 379 708 353Q745 327 766 283Q786 239 786 184Q786 130 764 86Q742 42 706 16Q669 -10 623 -10ZM623 79Q653 79 670 109Q686 139 686 184Q686 229 670 259Q654 289 623 289Q593 289 576 259Q559 229 559 184Q559 139 576 109Q592 79 623 79ZM206 -2Q190 -2 172 12Q154 25 154 47Q154 60 164 77L562 678Q580 702 603 702Q620 702 638 689Q655 676 655 653Q655 640 645 623L247 22Q229 -2 206 -2Z"],"+":[0.578,"M96 276Q72 276 56 292Q40 308 40 332Q40 356 56 371Q72 386 96 386H503Q527 386 543 370Q559 355 559 331Q559 307 543 292Q527 276 503 276ZM298 81Q270 81 252 99Q233 117 233 145V535Q233 563 252 581Q271 599 299 599Q328 599 346 581Q363 563 363 535V145Q363 117 345 99Q327 81 298 81Z"],"-":[0.396,"M111 247Q85 247 68 264Q50 281 50 307Q50 333 68 350Q85 366 111 366H285Q311 366 328 349Q346 331 346 305Q346 280 328 264Q311 247 285 247Z"],"−":[0.619,"M109 276Q84 276 67 292Q50 309 50 332Q50 355 67 370Q84 386 109 386H510Q536 386 552 370Q569 355 569 332Q569 309 552 292Q536 276 510 276Z"],"×":[0.501,"M105 125Q84 125 67 142Q50 159 50 181Q50 203 67 220L355 508Q372 525 395 525Q420 525 436 507Q451 489 451 470Q451 448 433 430L145 143Q127 125 105 125ZM355 142 67 430Q51 447 51 470Q51 495 68 510Q86 526 105 526Q127 526 145 508L433 220Q450 203 450 180Q450 155 432 140Q415 125 395 125Q374 125 355 142Z"],"€":[0.627,"M54 213Q28 213 10 230Q-7 246 -7 271Q-7 296 10 312Q28 328 54 328H358Q384 328 402 312Q419 296 419 271Q419 246 402 230Q384 213 358 213ZM54 365Q28 365 10 382Q-7 398 -7 423Q-7 448 10 464Q28 480 54 480H358Q384 480 402 464Q419 448 419 423Q419 398 402 382Q384 365 358 365ZM420 -10Q352 -10 291 13Q230 36 182 81Q135 126 108 194Q80 261 80 350Q80 427 105 492Q130 557 176 604Q222 652 284 678Q346 705 420 705Q458 705 496 695Q533 685 565 666Q591 653 596 625Q600 597 581 574Q568 556 548 554Q527 552 506 562Q487 573 465 579Q443 585 420 585Q355 585 305 555Q255 525 228 472Q200 420 200 350Q200 269 230 216Q259 162 309 136Q359 110 420 110Q443 110 464 115Q486 120 506 133Q527 143 548 140Q568 137 582 119Q602 94 596 68Q591 41 566 29Q543 16 519 8Q495 -1 470 -6Q446 -10 420 -10Z"],"$":[0.597,"M300 -10Q230 -10 174 8Q118 25 67 69Q54 80 47 94Q40 108 40 122Q40 145 56 162Q73 180 98 180Q117 180 132 168Q170 137 208 121Q245 105 300 105Q337 105 368 116Q399 128 418 148Q437 167 437 192Q437 222 419 243Q401 264 364 278Q327 293 270 301Q216 309 175 326Q134 342 106 368Q79 393 65 428Q51 462 51 505Q51 570 84 616Q118 662 175 686Q232 710 301 710Q366 710 422 690Q477 671 512 641Q541 618 541 588Q541 566 524 548Q507 530 484 530Q469 530 457 539Q441 553 414 566Q387 578 357 586Q327 595 301 595Q258 595 228 584Q199 573 184 554Q169 535 169 510Q169 480 186 460Q204 441 237 430Q270 418 316 409Q376 398 422 383Q467 368 497 344Q527 321 542 286Q557 250 557 199Q557 134 521 87Q485 40 426 15Q368 -10 300 -10ZM372 -64Q372 -90 354 -108Q337 -125 311 -125Q286 -125 269 -108Q252 -90 252 -64V740Q252 766 270 784Q287 801 313 801Q339 801 356 784Q372 766 372 740Z"],"£":[0.624,"M82 318Q59 318 44 334Q28 349 28 372Q28 394 44 408Q59 422 82 422H370Q393 422 408 406Q424 391 424 368Q424 346 408 332Q393 318 370 318ZM204 137Q245 137 285 124Q325 112 364 100Q402 87 437 87Q454 87 477 95Q500 103 514 110Q523 115 534 118Q546 122 555 122Q579 122 592 106Q604 90 604 68Q604 42 585 24Q566 5 525 -9Q506 -16 481 -18Q456 -21 436 -20Q412 -19 377 -12Q342 -4 305 6Q268 15 236 22Q204 29 186 29Q174 29 160 28Q146 27 134 25Q121 23 111 20Q94 15 84 8Q74 0 57 0Q39 0 25 14Q11 27 11 50Q11 73 25 90Q39 107 64 117Q84 125 109 130Q134 134 160 136Q185 137 204 137ZM203 72 109 95Q122 103 132 120Q143 137 150 162Q156 186 156 217Q156 257 146 294Q136 332 124 366Q111 401 101 433Q91 465 91 494Q91 557 118 606Q146 654 198 682Q249 710 321 710Q362 710 398 700Q434 691 462 675Q488 660 504 642Q519 624 519 604Q519 579 501 561Q483 543 459 543Q446 543 434 548Q422 553 415 560Q396 578 374 587Q351 596 322 596Q287 596 263 580Q239 565 227 541Q215 517 215 491Q215 469 225 439Q235 409 248 376Q260 342 270 309Q280 276 280 248Q280 209 268 176Q255 144 237 118Q219 92 203 72Z"],"¥":[0.596,"M164 114Q138 114 120 129Q103 144 103 167Q103 190 120 204Q138 219 164 219H458Q484 219 502 204Q519 190 519 167Q519 144 502 129Q484 114 458 114ZM162 258Q136 258 118 273Q101 288 101 311Q101 334 118 348Q136 363 162 363H456Q482 363 500 348Q517 334 517 311Q517 288 500 273Q482 258 456 258ZM521 703Q544 703 562 686Q581 668 581 641Q581 632 578 622Q576 613 570 604L350 279L368 348V61Q368 35 350 18Q332 0 303 0Q275 0 256 18Q238 35 238 61V340L246 308L35 595Q25 608 21 620Q17 632 17 642Q17 660 28 674Q40 688 56 696Q73 703 87 703Q117 703 136 675L324 385L296 389L471 673Q480 688 494 696Q508 703 521 703Z"],"/":[0.568,"M84 -134Q67 -134 49 -120Q31 -106 31 -84Q31 -72 37 -60L443 771Q450 785 462 793Q474 801 487 801Q504 801 522 788Q539 774 539 751Q539 739 533 727L128 -104Q121 -118 110 -126Q98 -134 84 -134Z"],":":[0.273,"M130 391Q101 391 86 406Q70 422 70 451V468Q70 497 86 512Q101 528 130 528H143Q172 528 188 512Q203 497 203 468V451Q203 422 188 406Q172 391 143 391ZM130 0Q101 0 86 16Q70 31 70 60V77Q70 106 86 122Q101 137 130 137H143Q172 137 188 122Q203 106 203 77V60Q203 31 188 16Q172 0 143 0Z"]," ":[0.28,""],"a":[0.628,"M503 545Q529 545 546 528Q563 511 563 484V61Q563 35 546 18Q529 0 503 0Q477 0 460 18Q443 35 443 61V110L465 101Q465 88 451 70Q437 51 413 33Q389 15 356 2Q324 -10 286 -10Q217 -10 161 26Q105 61 72 124Q40 186 40 267Q40 349 72 412Q105 474 160 510Q215 545 282 545Q325 545 361 532Q397 519 424 499Q450 479 464 458Q479 438 479 424L443 411V484Q443 510 460 528Q477 545 503 545ZM301 100Q345 100 378 122Q411 144 430 182Q448 220 448 267Q448 315 430 353Q411 391 378 413Q345 435 301 435Q258 435 225 413Q192 391 174 353Q155 315 155 267Q155 220 174 182Q192 144 225 122Q258 100 301 100Z"],"b":[0.628,"M342 545Q412 545 468 510Q523 474 556 412Q588 350 588 268Q588 186 556 124Q523 61 468 26Q414 -10 346 -10Q306 -10 271 3Q236 16 210 36Q183 56 168 76Q154 97 154 111L185 124V51Q185 25 168 8Q151 -10 125 -10Q99 -10 82 7Q65 24 65 51V679Q65 705 82 722Q99 740 125 740Q151 740 168 722Q185 705 185 679V425L168 434Q168 447 182 466Q196 484 220 502Q244 521 276 533Q307 545 342 545ZM327 435Q283 435 250 413Q217 391 198 354Q180 316 180 268Q180 221 198 182Q217 144 250 122Q283 100 327 100Q371 100 404 122Q436 144 454 182Q473 221 473 268Q473 316 454 354Q436 391 404 413Q371 435 327 435Z"],"c":[0.52,"M303 545Q360 545 402 533Q445 521 468 500Q492 478 492 448Q492 428 480 410Q468 393 445 393Q429 393 418 398Q408 402 400 409Q392 416 381 422Q371 428 350 432Q330 435 320 435Q269 435 234 413Q198 391 179 354Q160 316 160 267Q160 219 180 182Q199 144 234 122Q268 100 313 100Q338 100 356 103Q374 106 386 112Q400 120 411 129Q422 138 444 138Q470 138 484 122Q498 105 498 81Q498 56 470 36Q442 15 396 2Q351 -10 298 -10Q219 -10 161 26Q103 63 72 126Q40 189 40 267Q40 349 74 412Q107 474 166 510Q226 545 303 545Z"],"d":[0.628,"M503 740Q529 740 546 723Q563 706 563 679V61Q563 35 546 18Q529 0 503 0Q477 0 460 18Q443 35 443 61V110L465 101Q465 88 451 70Q437 51 413 33Q389 15 356 2Q324 -10 286 -10Q217 -10 161 26Q105 61 72 124Q40 186 40 267Q40 349 72 412Q105 474 160 510Q215 545 282 545Q325 545 361 532Q397 519 424 499Q450 479 464 458Q479 438 479 424L443 411V679Q443 705 460 722Q477 740 503 740ZM301 100Q345 100 378 122Q411 144 430 182Q448 220 448 267Q448 315 430 353Q411 391 378 413Q345 435 301 435Q258 435 225 413Q192 391 174 353Q155 315 155 267Q155 220 174 182Q192 144 225 122Q258 100 301 100Z"],"e":[0.59,"M317 -10Q232 -10 170 26Q107 61 74 122Q40 183 40 260Q40 350 76 414Q113 477 172 511Q231 545 297 545Q348 545 394 524Q439 503 474 466Q509 430 530 382Q550 334 550 280Q549 256 531 241Q513 226 489 226H107L77 326H444L422 306V333Q420 362 402 385Q383 408 356 422Q328 435 297 435Q267 435 241 427Q215 419 196 400Q177 381 166 349Q155 317 155 268Q155 214 178 176Q200 139 236 120Q271 100 311 100Q348 100 370 106Q392 112 406 120Q419 129 430 135Q448 144 464 144Q486 144 500 129Q515 114 515 94Q515 67 487 45Q461 23 414 6Q367 -10 317 -10Z"],"f":[0.437,"M340 740Q362 740 383 734Q404 728 418 714Q432 701 432 679Q432 654 418 640Q403 625 384 625Q375 625 357 630Q339 634 322 634Q297 634 284 623Q270 612 265 598Q260 583 260 572V61Q260 35 243 18Q226 0 200 0Q174 0 157 18Q140 35 140 61V571Q140 642 190 691Q240 740 340 740ZM351 525Q375 525 391 510Q407 494 407 470Q407 446 391 430Q375 415 351 415H86Q62 415 46 430Q30 446 30 470Q30 494 46 510Q62 525 86 525Z"],"g":[0.638,"M287 545Q329 545 364 532Q399 519 424 499Q450 479 464 458Q479 438 479 424L453 411V484Q453 510 470 528Q487 545 513 545Q539 545 556 528Q573 511 573 484V39Q573 -48 536 -100Q498 -153 437 -176Q376 -200 306 -200Q286 -200 254 -195Q222 -190 193 -183Q164 -176 149 -170Q119 -157 108 -138Q96 -118 103 -96Q112 -67 132 -56Q152 -46 174 -54Q184 -57 207 -66Q230 -75 258 -82Q285 -90 306 -90Q381 -90 417 -60Q453 -30 453 23V110L465 101Q465 88 452 70Q438 51 414 33Q391 15 359 2Q327 -10 291 -10Q220 -10 163 26Q106 61 73 124Q40 186 40 267Q40 349 73 412Q106 474 162 510Q218 545 287 545ZM306 435Q261 435 227 413Q193 391 174 353Q155 315 155 267Q155 220 174 182Q193 144 227 122Q261 100 306 100Q352 100 386 122Q420 144 439 182Q458 220 458 267Q458 315 439 353Q420 391 386 413Q352 435 306 435Z"],"h":[0.586,"M346 545Q418 545 456 514Q493 483 507 432Q521 380 521 317V61Q521 35 504 18Q487 0 461 0Q435 0 418 18Q401 35 401 61V317Q401 350 393 376Q385 403 364 419Q343 435 304 435Q266 435 239 419Q212 403 198 376Q185 350 185 317V61Q185 35 168 18Q151 0 125 0Q99 0 82 18Q65 35 65 61V679Q65 705 82 722Q99 740 125 740Q151 740 168 722Q185 705 185 679V431L170 434Q179 451 195 470Q211 490 234 507Q257 524 285 534Q313 545 346 545Z"],"i":[0.236,"M178 61Q178 35 161 18Q144 0 118 0Q92 0 75 18Q58 35 58 61V474Q58 500 75 518Q92 535 118 535Q144 535 161 518Q178 500 178 474ZM117 600Q83 600 69 611Q55 622 55 650V669Q55 698 70 708Q86 719 118 719Q153 719 167 708Q181 697 181 669V650Q181 621 166 610Q151 600 117 600Z"],"j":[0.275,"M200 -10Q200 -67 178 -108Q156 -150 119 -173Q82 -196 36 -196Q11 -196 -4 -180Q-20 -163 -20 -140V-129Q-20 -107 -6 -94Q9 -81 31 -74Q55 -66 65 -52Q75 -37 78 -17Q80 3 80 25V474Q80 500 97 518Q114 535 140 535Q166 535 183 518Q200 500 200 474ZM138 600Q104 600 90 611Q76 622 76 650V669Q76 698 92 708Q107 719 139 719Q174 719 188 708Q202 697 202 669V650Q202 621 187 610Q172 600 138 600Z"],"k":[0.569,"M135 0Q109 0 92 18Q75 35 75 61V679Q75 705 92 722Q109 740 135 740Q161 740 178 722Q195 705 195 679V61Q195 35 178 18Q161 0 135 0ZM453 535Q476 535 493 516Q510 497 510 479Q510 455 486 434L185 157L180 295L409 516Q428 535 453 535ZM468 1Q442 1 424 21L239 217L330 301L510 105Q529 85 529 60Q529 34 508 18Q488 1 468 1Z"],"l":[0.27,"M195 61Q195 35 178 18Q160 0 134 0Q109 0 92 18Q75 35 75 61V679Q75 705 92 722Q110 740 136 740Q162 740 178 722Q195 705 195 679Z"],"m":[0.922,"M346 545Q426 545 464 506Q502 468 514 407L497 416L505 432Q517 455 542 482Q567 508 602 526Q638 545 682 545Q754 545 792 514Q829 483 843 432Q857 380 857 317V61Q857 35 840 18Q823 0 797 0Q771 0 754 18Q737 35 737 61V317Q737 350 729 376Q721 403 700 419Q679 435 640 435Q602 435 575 419Q548 403 534 376Q521 350 521 317V61Q521 35 504 18Q487 0 461 0Q435 0 418 18Q401 35 401 61V317Q401 350 393 376Q385 403 364 419Q343 435 304 435Q266 435 239 419Q212 403 198 376Q185 350 185 317V61Q185 35 168 18Q151 0 125 0Q99 0 82 18Q65 35 65 61V474Q65 500 82 518Q99 535 125 535Q151 535 168 518Q185 500 185 474V431L170 434Q179 451 195 470Q211 490 234 507Q257 524 285 534Q313 545 346 545Z"],"n":[0.596,"M351 545Q425 545 464 514Q502 483 516 432Q531 380 531 317V61Q531 35 514 18Q497 0 471 0Q445 0 428 18Q411 35 411 61V317Q411 350 402 376Q394 403 372 419Q350 435 309 435Q269 435 242 419Q214 403 200 376Q185 350 185 317V61Q185 35 168 18Q151 0 125 0Q99 0 82 18Q65 35 65 61V474Q65 500 82 518Q99 535 125 535Q151 535 168 518Q185 500 185 474V431L170 434Q179 451 196 470Q213 490 236 507Q259 524 288 534Q317 545 351 545Z"],"o":[0.624,"M584 267Q584 185 548 122Q511 60 450 25Q388 -10 312 -10Q236 -10 174 25Q113 60 76 122Q40 185 40 267Q40 349 76 412Q113 474 174 510Q236 545 312 545Q388 545 450 510Q511 474 548 412Q584 349 584 267ZM464 267Q464 318 444 356Q423 393 388 414Q354 435 312 435Q270 435 236 414Q201 393 180 356Q160 318 160 267Q160 217 180 180Q201 142 236 121Q270 100 312 100Q354 100 388 121Q423 142 444 180Q464 217 464 267Z"],"p":[0.628,"M342 545Q412 545 468 510Q523 474 556 412Q588 350 588 268Q588 186 556 124Q523 61 468 26Q414 -10 346 -10Q306 -10 271 3Q236 16 210 36Q183 56 168 76Q154 97 154 111L185 124V-139Q185 -165 168 -182Q151 -200 125 -200Q99 -200 82 -183Q65 -166 65 -139V474Q65 500 82 518Q99 535 125 535Q151 535 168 518Q185 500 185 474V425L168 434Q168 447 182 466Q196 484 220 502Q244 521 276 533Q307 545 342 545ZM327 435Q283 435 250 413Q217 391 198 354Q180 316 180 268Q180 221 198 182Q217 144 250 122Q283 100 327 100Q371 100 404 122Q436 144 454 182Q473 221 473 268Q473 316 454 354Q436 391 404 413Q371 435 327 435Z"],"q":[0.628,"M503 535Q529 535 546 518Q563 501 563 474V-139Q563 -165 546 -182Q529 -200 503 -200Q477 -200 460 -182Q443 -165 443 -139V110L465 101Q465 88 451 70Q437 51 413 33Q389 15 356 2Q324 -10 286 -10Q217 -10 161 26Q105 61 72 124Q40 186 40 267Q40 349 72 412Q105 474 160 510Q215 545 282 545Q325 545 361 532Q397 519 424 499Q450 479 464 458Q479 438 479 424L443 411V474Q443 500 460 518Q477 535 503 535ZM301 100Q345 100 378 122Q411 144 430 182Q448 220 448 267Q448 315 430 353Q411 391 378 413Q345 435 301 435Q258 435 225 413Q192 391 174 353Q155 315 155 267Q155 220 174 182Q192 144 225 122Q258 100 301 100Z"],"r":[0.434,"M125 0Q99 0 82 18Q65 35 65 61V474Q65 500 82 518Q99 535 125 535Q151 535 168 518Q185 500 185 474V380L178 447Q189 471 206 490Q224 508 246 520Q268 533 293 539Q318 545 343 545Q373 545 394 528Q414 511 414 488Q414 455 397 440Q380 426 360 426Q341 426 326 433Q310 440 290 440Q272 440 254 432Q235 423 220 405Q204 387 194 360Q185 334 185 298V61Q185 35 168 18Q151 0 125 0Z"],"s":[0.482,"M34 83Q24 97 25 119Q26 141 51 157Q67 167 85 166Q103 164 120 147Q149 118 181 102Q213 86 261 86Q276 87 294 90Q312 94 326 106Q339 119 339 145Q339 167 324 180Q309 193 284 202Q260 211 230 219Q199 228 166 239Q134 250 107 268Q80 285 63 314Q46 343 46 387Q46 437 74 472Q102 507 146 526Q191 545 240 545Q271 545 305 538Q339 530 370 514Q401 497 422 470Q433 455 435 434Q437 413 416 396Q401 384 381 386Q361 387 348 399Q331 421 302 434Q274 447 237 447Q222 447 204 444Q187 440 174 428Q161 417 161 392Q161 369 176 356Q191 342 216 334Q242 325 271 317Q301 309 332 298Q363 287 389 269Q415 251 431 222Q447 194 447 150Q447 99 417 63Q387 27 342 8Q297 -10 250 -10Q191 -10 132 10Q73 31 34 83Z"],"t":[0.409,"M71 525H308Q332 525 348 509Q364 493 364 469Q364 446 348 430Q332 415 308 415H71Q47 415 31 431Q15 447 15 471Q15 494 31 510Q47 525 71 525ZM178 650Q204 650 220 632Q237 615 237 589V144Q237 130 242 121Q248 112 258 108Q267 104 278 104Q290 104 300 108Q310 113 323 113Q337 113 348 100Q360 87 360 64Q360 36 330 18Q299 0 264 0Q243 0 218 4Q192 7 170 20Q147 34 132 62Q117 90 117 139V589Q117 615 134 632Q152 650 178 650Z"],"u":[0.587,"M462 535Q488 535 505 518Q522 500 522 474V220Q522 114 463 52Q404 -10 293 -10Q182 -10 124 52Q65 114 65 220V474Q65 500 82 518Q99 535 125 535Q151 535 168 518Q185 500 185 474V220Q185 159 212 130Q239 100 293 100Q348 100 375 130Q402 159 402 220V474Q402 500 419 518Q436 535 462 535Z"],"v":[0.562,"M89 535Q108 535 124 526Q140 516 148 497L295 161L273 151L423 496Q440 536 476 534Q501 534 516 518Q532 503 532 480Q532 473 530 465Q527 457 524 450L337 38Q321 2 286 0Q267 -3 250 7Q232 17 223 38L37 450Q35 455 32 463Q30 471 30 482Q30 500 46 518Q62 535 89 535Z"],"w":[0.768,"M681 535Q704 535 721 518Q738 500 738 473Q738 466 737 460Q736 455 734 450L581 38Q574 18 556 8Q538 -3 518 0Q484 2 467 38L368 323L394 322L301 38Q284 2 250 0Q231 -3 212 8Q194 18 187 38L34 450Q30 461 30 473Q30 497 46 516Q62 535 90 535Q109 535 124 526Q139 517 145 497L266 169L241 171L332 418Q348 455 387 455Q409 455 420 446Q432 436 439 418L530 171L500 167L623 497Q635 535 681 535Z"],"x":[0.487,"M76 535Q105 535 125 510L459 95Q472 79 472 59Q472 34 453 16Q434 -2 411 -2Q382 -2 362 24L28 439Q15 455 15 475Q15 501 34 518Q52 535 76 535ZM77 -1Q57 -1 38 14Q18 30 18 52Q18 72 33 90L186 277L246 177L125 24Q106 -1 77 -1ZM410 535Q434 535 450 518Q467 502 467 481Q467 471 464 461Q461 451 453 442L302 258L239 345L362 508Q382 535 410 535Z"],"y":[0.587,"M462 535Q488 535 505 518Q522 500 522 474V49Q522 -43 488 -98Q453 -152 395 -176Q337 -200 265 -200Q233 -200 197 -195Q161 -190 138 -180Q108 -167 96 -148Q85 -128 92 -106Q101 -77 121 -66Q141 -56 163 -64Q179 -69 205 -80Q231 -90 265 -90Q311 -90 342 -78Q372 -65 388 -36Q403 -6 403 45V112L424 88Q407 55 382 34Q356 12 321 1Q286 -10 241 -10Q188 -10 148 14Q109 39 87 82Q65 126 65 182V474Q65 500 82 518Q99 535 125 535Q151 535 168 518Q185 500 185 474V218Q185 153 214 126Q242 100 293 100Q328 100 352 114Q376 127 389 154Q402 180 402 218V474Q402 500 419 518Q436 535 462 535Z"],"z":[0.484,"M406 110Q430 110 446 94Q462 79 462 55Q462 32 446 16Q430 0 406 0H84Q59 0 44 18Q29 36 30 54Q31 69 34 80Q37 92 49 107L298 429L296 415H93Q69 415 53 431Q37 447 37 471Q37 494 53 510Q69 525 93 525H401Q424 525 440 508Q456 491 454 465Q453 455 450 445Q448 435 437 421L192 104V110Z"],"A":[0.639,"M332 543 116 35Q109 16 94 6Q80 -5 63 -5Q36 -5 23 10Q10 25 10 47Q10 56 13 66L262 664Q270 684 286 695Q303 706 322 704Q340 704 356 694Q371 683 378 664L624 78Q629 65 629 54Q629 27 612 11Q594 -5 573 -5Q555 -5 540 6Q526 17 518 36L303 537ZM147 157 202 272H472L491 157Z"],"B":[0.655,"M388 700Q484 700 531 655Q578 610 578 522Q578 475 555 440Q532 404 487 384Q442 365 376 365L380 410Q411 410 451 402Q491 393 528 372Q566 350 590 312Q615 273 615 213Q615 147 594 105Q572 63 537 40Q502 17 462 8Q422 0 385 0H136Q110 0 92 18Q75 35 75 61V639Q75 665 92 682Q110 700 136 700ZM370 582H192L205 598V417L193 426H373Q402 426 425 445Q448 464 448 500Q448 543 426 562Q405 582 370 582ZM378 308H196L205 316V105L195 115H385Q431 115 458 140Q485 164 485 213Q485 258 467 278Q449 298 424 303Q399 308 378 308Z"],"C":[0.627,"M565 666Q591 653 596 625Q600 597 581 574Q568 556 548 554Q527 552 506 562Q482 573 456 579Q429 585 400 585Q346 585 304 568Q261 551 231 520Q201 488 186 445Q170 402 170 350Q170 289 188 244Q205 199 236 169Q267 139 309 124Q351 110 400 110Q427 110 454 115Q481 120 506 133Q527 143 548 140Q568 137 582 119Q602 94 596 68Q591 41 566 29Q540 16 512 8Q485 -1 457 -6Q429 -10 400 -10Q328 -10 264 13Q199 36 148 81Q98 126 69 194Q40 261 40 350Q40 427 66 492Q93 557 142 604Q190 652 256 678Q322 705 400 705Q444 705 486 695Q528 685 565 666Z"],"D":[0.715,"M375 700Q447 700 503 673Q559 646 598 598Q636 549 656 486Q675 422 675 350Q675 253 640 174Q605 94 538 47Q472 0 375 0H136Q110 0 92 18Q75 35 75 61V639Q75 665 92 682Q110 700 136 700ZM365 115Q428 115 468 148Q508 180 526 234Q545 287 545 350Q545 397 534 440Q524 482 502 514Q480 547 446 566Q412 585 365 585H190L200 594V104L194 115Z"],"E":[0.572,"M136 700H471Q497 700 514 684Q532 667 532 641Q532 616 514 600Q497 585 471 585H191L200 602V407L192 415H426Q452 415 470 398Q487 382 487 356Q487 331 470 316Q452 300 426 300H195L200 308V106L192 115H471Q497 115 514 98Q532 80 532 57Q532 32 514 16Q497 0 471 0H136Q110 0 92 18Q75 35 75 61V639Q75 665 92 682Q110 700 136 700Z"],"F":[0.562,"M138 0Q110 0 92 18Q75 35 75 61V639Q75 665 92 682Q110 700 136 700H461Q487 700 504 684Q522 667 522 641Q522 619 504 602Q487 585 461 585H191L200 597V396L193 409H416Q442 409 460 392Q477 376 477 350Q477 328 460 311Q442 294 416 294H191L200 303V61Q200 35 182 18Q163 0 138 0Z"],"G":[0.696,"M405 -10Q329 -10 263 18Q197 46 147 96Q97 145 68 210Q40 275 40 350Q40 425 68 490Q97 555 147 604Q197 654 263 682Q329 710 405 710Q452 710 496 700Q540 690 577 670Q592 662 600 648Q607 635 607 621Q607 597 591 578Q575 559 550 559Q542 559 534 561Q525 563 517 567Q492 578 464 584Q436 590 405 590Q340 590 286 558Q233 525 202 470Q170 416 170 350Q170 285 202 230Q233 175 286 142Q340 110 405 110Q435 110 471 116Q507 122 530 132L521 102V273L538 258H427Q401 258 384 275Q366 292 366 318Q366 344 384 361Q401 378 427 378H591Q617 378 634 360Q651 343 651 317V105Q651 85 642 72Q632 59 620 51Q574 23 520 6Q465 -10 405 -10Z"],"H":[0.719,"M139 700Q163 700 182 682Q200 665 200 639V61Q200 35 181 18Q162 0 137 0Q109 0 92 18Q75 35 75 61V639Q75 665 93 682Q111 700 139 700ZM582 700Q610 700 627 682Q644 665 644 639V61Q644 35 626 18Q609 0 580 0Q556 0 538 18Q519 35 519 61V639Q519 665 538 682Q557 700 582 700ZM136 409H582V294H136Z"],"I":[0.275,"M200 61Q200 35 181 18Q162 0 137 0Q109 0 92 18Q75 35 75 61V639Q75 665 93 682Q111 700 139 700Q163 700 182 682Q200 665 200 639Z"],"J":[0.552,"M238 -10Q181 -10 132 13Q83 36 52 79Q40 97 40 114Q40 139 60 156Q79 173 98 173Q113 173 128 164Q142 155 154 143Q174 125 194 118Q213 110 238 110Q268 110 294 125Q320 140 336 165Q352 190 352 219V639Q352 665 371 682Q390 700 415 700Q443 700 460 682Q477 665 477 639V219Q477 158 445 106Q413 54 359 22Q305 -10 238 -10Z"],"K":[0.655,"M557 0Q529 0 512 23L281 327L372 420L611 104Q625 85 625 63Q625 35 604 18Q583 0 557 0ZM569 705Q593 705 608 686Q624 666 624 646Q624 625 606 607L187 206L182 349L520 682Q543 705 569 705ZM137 0Q109 0 92 18Q75 35 75 61V639Q75 665 93 682Q111 700 139 700Q167 700 184 682Q200 665 200 639V61Q200 35 183 18Q166 0 137 0Z"],"L":[0.562,"M461 117Q487 117 504 100Q522 84 522 58Q522 33 504 16Q487 0 461 0H136Q110 0 92 18Q75 35 75 61V639Q75 665 93 682Q111 700 139 700Q163 700 182 682Q200 665 200 639V100L178 117Z"],"M":[0.819,"M138 701Q152 701 168 694Q183 686 191 674L434 300L384 302L633 674Q652 701 682 701Q706 701 725 684Q744 667 744 640V61Q744 35 727 18Q710 0 682 0Q654 0 636 18Q619 35 619 61V532L658 523L454 212Q445 201 432 193Q418 185 404 186Q391 185 378 193Q364 201 355 212L164 514L190 567V61Q190 35 174 18Q158 0 132 0Q107 0 91 18Q75 35 75 61V640Q75 665 94 683Q112 701 138 701Z"],"N":[0.735,"M606 700Q630 700 645 684Q660 668 660 644V61Q660 35 642 18Q625 0 599 0Q586 0 572 4Q559 9 552 17L159 516L185 532V56Q185 32 170 16Q154 0 129 0Q105 0 90 16Q75 32 75 56V639Q75 665 92 682Q110 700 136 700Q150 700 165 694Q180 689 187 678L568 192L551 180V644Q551 668 566 684Q581 700 606 700Z"],"O":[0.759,"M719 350Q719 275 694 210Q669 145 624 96Q578 46 516 18Q453 -10 379 -10Q305 -10 243 18Q181 46 136 96Q90 145 65 210Q40 275 40 350Q40 425 65 490Q90 555 136 604Q181 654 243 682Q305 710 379 710Q453 710 516 682Q578 654 624 604Q669 555 694 490Q719 425 719 350ZM589 350Q589 417 562 472Q535 526 488 558Q441 590 379 590Q317 590 270 558Q223 526 196 472Q170 418 170 350Q170 283 196 228Q223 174 270 142Q317 110 379 110Q441 110 488 142Q535 174 562 228Q589 283 589 350Z"],"P":[0.603,"M364 700Q416 700 462 670Q507 640 535 589Q563 538 563 475Q563 413 535 362Q507 311 462 280Q416 250 364 250H180L190 268V61Q190 35 174 18Q158 0 132 0Q107 0 91 18Q75 35 75 61V639Q75 665 92 682Q110 700 136 700ZM364 364Q383 364 401 380Q419 396 431 422Q443 447 443 475Q443 504 431 529Q419 554 401 570Q383 585 364 585H178L190 603V348L179 364Z"],"Q":[0.755,"M723 -28Q744 -28 762 -46Q780 -63 780 -86Q780 -109 760 -130Q739 -150 707 -166Q675 -182 640 -191Q606 -200 578 -200Q516 -200 479 -188Q442 -177 418 -162Q394 -148 373 -136Q352 -125 322 -125Q303 -125 292 -132Q280 -138 266 -144Q253 -151 229 -151Q204 -151 187 -132Q170 -113 170 -91Q170 -52 205 -39L412 38L502 16L308 -56L365 -23Q400 -23 426 -34Q453 -44 477 -57Q501 -70 526 -80Q552 -91 585 -91Q612 -91 630 -82Q649 -73 663 -62Q680 -49 694 -38Q707 -28 723 -28ZM719 350Q719 275 694 210Q669 145 624 96Q578 46 516 18Q453 -10 379 -10Q305 -10 243 18Q181 46 136 96Q90 145 65 210Q40 275 40 350Q40 425 65 490Q90 555 136 604Q181 654 243 682Q305 710 379 710Q453 710 516 682Q578 654 624 604Q669 555 694 490Q719 425 719 350ZM589 350Q589 417 562 472Q535 526 488 558Q441 590 379 590Q317 590 270 558Q223 526 196 472Q170 418 170 350Q170 283 196 228Q223 174 270 142Q317 110 379 110Q441 110 488 142Q535 174 562 228Q589 283 589 350Z"],"R":[0.687,"M147 0Q119 0 97 18Q75 35 75 61V639Q75 665 92 682Q110 700 136 700H424Q476 700 522 672Q567 645 595 596Q623 548 623 485Q623 447 608 411Q592 375 566 346Q539 317 506 301L507 324Q535 309 554 288Q572 268 582 244Q593 221 595 194Q599 169 600 150Q602 131 606 118Q611 105 624 98Q646 85 652 60Q657 36 640 17Q629 4 612 0Q595 -3 578 0Q561 4 550 10Q533 20 516 40Q499 59 488 92Q478 125 478 177Q478 194 472 208Q466 223 455 234Q444 244 427 250Q410 255 387 255H185L200 278V61Q200 35 186 18Q172 0 147 0ZM186 358H419Q437 358 454 374Q471 391 482 420Q493 448 493 482Q493 526 470 556Q446 585 419 585H188L200 617V334Z"],"S":[0.597,"M300 -10Q230 -10 174 8Q118 25 67 69Q54 80 47 94Q40 108 40 122Q40 145 56 162Q73 180 98 180Q117 180 132 168Q170 137 208 121Q245 105 300 105Q337 105 368 116Q399 128 418 148Q437 167 437 192Q437 222 419 243Q401 264 364 278Q327 293 270 301Q216 309 175 326Q134 342 106 368Q79 393 65 428Q51 462 51 505Q51 570 84 616Q118 662 175 686Q232 710 301 710Q366 710 422 690Q477 671 512 641Q541 618 541 588Q541 566 524 548Q507 530 484 530Q469 530 457 539Q441 553 414 566Q387 578 357 586Q327 595 301 595Q258 595 228 584Q199 573 184 554Q169 535 169 510Q169 480 186 460Q204 441 237 430Q270 418 316 409Q376 398 422 383Q467 368 497 344Q527 321 542 286Q557 250 557 199Q557 134 521 87Q485 40 426 15Q368 -10 300 -10Z"],"T":[0.626,"M312 0Q284 0 266 18Q248 35 248 61V641H378V61Q378 35 360 18Q341 0 312 0ZM91 585Q65 585 48 601Q30 617 30 643Q30 669 48 684Q65 700 91 700H535Q561 700 578 684Q596 668 596 642Q596 616 578 600Q561 585 535 585Z"],"U":[0.705,"M572 701Q598 701 614 684Q630 666 630 640V278Q630 195 594 131Q559 67 497 31Q435 -5 353 -5Q271 -5 208 31Q146 67 110 131Q75 195 75 278V640Q75 666 93 684Q111 701 139 701Q162 701 180 684Q199 666 199 640V278Q199 228 220 192Q242 155 278 135Q313 115 353 115Q396 115 433 135Q470 155 493 192Q516 228 516 278V640Q516 666 531 684Q546 701 572 701Z"],"V":[0.678,"M586 702Q611 702 630 686Q648 669 648 644Q648 631 642 617L395 39Q386 19 370 10Q353 0 336 0Q320 1 305 10Q290 20 282 38L35 618Q32 624 31 630Q30 637 30 643Q30 672 51 688Q72 703 91 703Q129 703 146 664L365 149L330 148L531 664Q548 702 586 702Z"],"W":[0.943,"M862 703Q885 703 906 686Q927 668 927 638Q927 629 924 618L727 38Q721 20 706 10Q690 1 673 0Q656 0 640 10Q623 20 614 39L466 375L475 369L329 39Q320 20 304 10Q287 0 270 0Q254 1 238 10Q222 20 216 38L19 618Q16 629 16 638Q16 668 38 686Q59 703 82 703Q101 703 118 693Q134 683 140 664L299 182L277 183L419 524Q427 542 442 552Q457 563 476 562Q495 563 510 552Q525 542 532 524L662 198L646 188L803 664Q809 683 826 693Q843 703 862 703Z"],"X":[0.655,"M554 701Q577 701 594 683Q610 665 610 645Q610 626 597 609L396 344L328 437L505 672Q526 701 554 701ZM108 703Q137 703 157 677L597 92Q609 76 609 55Q609 27 589 11Q569 -5 549 -5Q520 -5 500 21L60 606Q47 622 47 642Q47 668 66 686Q86 703 108 703ZM99 -5Q77 -5 61 12Q45 28 45 48Q45 70 60 89L263 364L329 267L149 23Q129 -5 99 -5Z"],"Y":[0.596,"M521 703Q544 703 562 686Q581 668 581 641Q581 632 578 622Q576 613 570 604L343 279L361 348V61Q361 35 344 18Q326 0 303 0Q278 0 260 18Q243 35 243 61V340L251 308L35 595Q25 608 21 620Q17 632 17 642Q17 669 38 686Q59 703 81 703Q109 703 130 675L322 410L294 414L471 673Q492 703 521 703Z"],"Z":[0.648,"M548 700Q570 700 592 684Q613 668 613 641Q613 622 599 603L216 111L204 115H538Q564 115 582 100Q599 84 599 58Q599 33 582 16Q564 0 538 0H99Q73 0 54 18Q35 37 35 59Q35 78 49 97L433 591L442 585H139Q113 585 96 601Q78 617 78 643Q78 669 96 684Q113 700 139 700Z"],"°":[0.393,"M196 385Q148 385 110 408Q73 430 52 467Q30 504 30 547Q30 592 52 629Q73 666 110 688Q148 710 196 710Q245 710 282 688Q320 666 342 629Q363 592 363 547Q363 504 342 467Q320 430 282 408Q245 385 196 385ZM196 465Q231 465 252 490Q273 516 273 547Q273 580 252 605Q231 630 196 630Q162 630 141 606Q120 582 120 547Q120 516 141 490Q162 465 196 465Z"],"²":[0.364,"M96 377Q76 377 63 390Q50 403 50 422Q50 435 55 444Q60 452 69 461L144 530Q171 556 190 582Q210 608 210 633Q210 653 200 662Q190 672 173 672Q161 672 150 665Q138 658 130 647Q123 639 115 636Q107 634 99 634Q77 634 66 646Q54 659 54 675Q54 698 75 717Q96 736 126 747Q156 758 183 758Q229 758 258 740Q286 721 299 693Q312 665 312 635Q312 612 301 590Q290 567 272 546Q254 525 233 505L166 447L160 457H273Q291 457 302 446Q314 434 314 417Q314 400 302 388Q291 377 273 377Z"],"³":[0.355,"M175 372Q144 372 120 377Q96 382 82 391Q60 404 60 428Q60 445 72 458Q83 470 101 470Q106 470 110 470Q115 469 122 464Q128 460 138 454Q149 448 166 448Q188 448 206 460Q225 471 225 499Q225 519 210 530Q194 541 170 541Q153 541 141 534Q129 528 110 528Q97 528 86 538Q75 549 75 564Q75 572 78 582Q80 591 87 596L187 676L212 672H101Q83 672 72 684Q60 695 60 713Q60 730 72 741Q83 752 101 752H253Q273 752 286 739Q299 726 299 706Q299 684 286 674L186 596L177 608Q182 610 187 612Q192 613 196 613Q239 613 265 597Q291 581 303 556Q315 530 315 501Q315 459 294 430Q273 401 241 386Q209 372 175 372Z"]}`),Inter:JSON.parse(`{"0":[0.683,"M341 -10Q247 -10 181 34Q114 79 79 162Q43 245 43 363Q43 481 79 565Q114 648 181 693Q247 737 341 737Q435 737 502 693Q569 648 604 565Q640 481 640 363Q640 245 605 162Q569 79 503 34Q436 -10 341 -10ZM341 123Q385 123 414 151Q444 179 460 232Q475 286 475 363Q475 441 460 495Q444 549 414 577Q384 606 342 606Q299 606 269 577Q239 549 223 495Q208 441 208 363Q208 286 223 232Q238 179 268 151Q298 123 341 123Z"],"1":[0.436,"M375 728V0H215V587H210L45 472V616L206 728Z"],"2":[0.634,"M57 0V115L318 353Q350 383 372 408Q394 432 406 456Q418 480 418 509Q418 541 403 563Q389 586 365 598Q341 610 309 610Q277 610 253 597Q229 584 215 560Q202 535 202 501H49Q49 573 82 626Q115 679 174 708Q233 737 310 737Q390 737 449 710Q508 682 541 633Q573 584 573 520Q573 479 557 439Q541 399 499 350Q458 301 381 232L281 136V131H583V0Z"],"3":[0.651,"M324 -10Q244 -10 181 18Q118 46 82 95Q46 144 45 208H207Q208 183 224 163Q239 144 266 133Q292 122 325 122Q359 122 385 134Q411 146 425 167Q440 188 440 216Q440 245 424 266Q409 288 380 300Q351 312 311 312H242V429H311Q345 429 371 441Q397 452 411 473Q426 494 426 521Q426 548 413 568Q401 588 378 599Q356 610 326 610Q295 610 270 599Q245 588 230 569Q215 549 214 522H60Q61 585 95 634Q130 682 190 710Q251 737 327 737Q403 737 460 710Q518 683 550 636Q582 589 582 531Q582 470 543 430Q504 389 442 379V373Q497 367 533 344Q570 321 589 286Q608 250 608 205Q608 143 572 94Q535 45 471 18Q407 -10 324 -10Z"],"4":[0.683,"M47 125V252L349 728H459V554H394L208 259V254H640V125ZM397 0V164L400 220V728H551V0Z"],"5":[0.628,"M310 -10Q233 -10 173 18Q113 46 78 95Q44 145 42 208H199Q200 181 215 160Q230 139 255 127Q280 116 310 116Q345 116 372 131Q399 147 414 175Q429 203 429 240Q429 277 414 305Q398 334 371 349Q344 365 308 365Q276 365 246 352Q217 338 202 315L58 341L92 728H544V596H224L207 418H211Q230 446 269 464Q308 482 357 482Q406 482 448 465Q489 447 520 415Q551 383 568 340Q585 296 585 244Q585 170 550 113Q516 55 454 23Q392 -10 310 -10Z"],"6":[0.656,"M338 -10Q280 -10 227 9Q174 28 133 70Q91 112 67 180Q43 249 43 349Q43 440 64 512Q85 584 124 634Q164 684 219 711Q274 737 342 737Q416 737 473 709Q529 680 564 631Q598 583 605 522H447Q438 559 410 579Q382 599 342 599Q296 599 264 572Q233 545 217 495Q201 444 201 376H206Q222 408 250 431Q277 454 313 466Q350 479 389 479Q454 479 505 449Q555 419 584 366Q613 313 613 245Q613 170 578 113Q543 55 481 23Q419 -10 338 -10ZM336 116Q371 116 398 132Q425 149 441 177Q457 205 457 240Q457 275 441 303Q426 331 399 347Q372 364 337 364Q312 364 290 354Q268 344 251 327Q235 310 226 288Q217 266 217 240Q217 206 232 177Q248 149 275 133Q302 116 336 116Z"],"7":[0.584,"M84 0 383 592V596H35V728H550V594L251 0Z"],"8":[0.658,"M328 -10Q246 -10 181 17Q117 44 80 91Q43 137 43 196Q43 241 64 279Q85 317 121 343Q158 368 203 375V380Q144 392 107 437Q69 482 69 541Q69 598 103 642Q137 686 195 712Q254 737 328 737Q403 737 462 712Q521 686 554 642Q588 598 588 541Q588 482 550 437Q513 392 455 380V375Q499 368 536 343Q572 317 593 279Q615 241 615 196Q615 137 578 91Q541 44 476 17Q412 -10 328 -10ZM328 107Q364 107 390 120Q417 133 431 156Q446 179 446 209Q446 239 431 263Q416 286 389 300Q363 313 328 313Q295 313 268 300Q241 286 226 263Q211 240 211 209Q211 179 226 156Q240 133 267 120Q294 107 328 107ZM328 429Q358 429 381 441Q404 453 417 475Q431 496 431 524Q431 552 418 572Q405 593 382 605Q358 617 328 617Q299 617 276 605Q252 593 240 572Q227 552 227 524Q227 496 240 475Q253 454 276 442Q299 429 328 429Z"],"9":[0.656,"M314 -11Q240 -11 183 18Q127 47 92 96Q58 146 51 206H209Q218 169 245 148Q273 127 314 127Q360 127 392 154Q423 182 439 233Q455 283 455 352H450Q434 320 406 297Q379 274 343 261Q307 249 267 249Q202 249 151 279Q101 309 72 362Q43 415 43 483Q43 558 78 616Q113 673 175 706Q237 739 319 739Q376 738 429 719Q481 700 523 658Q564 616 588 548Q613 479 613 379Q613 288 592 216Q571 144 531 93Q492 42 437 16Q382 -11 314 -11ZM318 364Q344 364 366 374Q388 384 405 401Q421 418 430 440Q439 462 439 488Q439 522 424 550Q408 578 381 595Q354 612 319 612Q285 612 258 595Q231 579 215 551Q199 523 199 488Q199 453 215 425Q230 397 257 381Q284 364 318 364Z"],".":[0.343,"M172 -10Q134 -10 109 15Q83 40 83 78Q83 115 109 140Q134 165 172 165Q209 165 235 140Q260 115 260 78Q260 40 235 15Q209 -10 172 -10Z"],",":[0.343,"M57 -197 100 112H256L164 -197Z"],"%":[1.022,"M248 375Q196 375 160 397Q123 420 105 457Q86 494 86 538V576Q86 620 105 658Q124 695 161 717Q197 739 248 739Q301 739 337 717Q373 695 392 658Q410 620 410 576V538Q410 493 391 456Q373 419 337 397Q300 375 248 375ZM248 470Q280 470 291 491Q303 512 303 538V576Q303 601 292 623Q281 645 248 645Q217 645 205 623Q194 600 194 576V538Q194 512 205 491Q217 470 248 470ZM774 -13Q721 -13 685 10Q649 32 631 69Q612 106 612 150V188Q612 233 631 270Q650 307 686 329Q723 352 774 352Q827 352 863 329Q899 307 918 270Q936 233 936 188V150Q936 106 917 69Q898 32 862 10Q826 -13 774 -13ZM774 82Q806 82 817 104Q829 125 829 150V188Q829 214 818 236Q807 258 774 258Q743 258 731 235Q719 213 719 188V150Q719 125 731 104Q743 82 774 82ZM206 0 706 728H811L311 0Z"],"+":[0.682,"M275 38V545H407V38ZM88 229V355H594V229Z"],"-":[0.47,"M401 359V235H68V359Z"],"−":[0.682,"M592 358V225H90V358Z"],"×":[0.682,"M506 29 79 455 177 554 604 127ZM177 29 79 127 506 554 604 455Z"],"€":[0.688,"M541 478 506 399H29L59 478ZM472 328 433 248H29L59 328ZM635 672 575 546Q562 554 542 566Q523 577 497 586Q472 594 440 594Q392 594 357 570Q321 546 302 495Q283 444 283 363Q283 281 302 230Q321 179 357 156Q392 133 440 133Q472 133 497 141Q522 149 541 161Q560 172 572 180L632 54Q593 22 544 6Q495 -10 440 -10Q347 -10 275 34Q202 78 162 161Q121 245 121 363Q121 481 162 565Q202 648 275 693Q347 737 440 737Q497 737 546 721Q594 704 635 672Z"],"$":[0.658,"M305 -96V824H364V-96ZM335 -10Q246 -10 180 17Q114 44 77 98Q40 152 38 233H193Q196 197 214 173Q232 149 263 136Q294 124 333 124Q371 124 399 135Q427 146 442 165Q457 184 457 210Q457 233 443 248Q429 264 402 276Q375 287 335 297L257 315Q164 338 111 386Q57 434 57 515Q57 582 94 632Q130 682 192 710Q255 737 336 737Q419 737 480 709Q541 681 575 631Q608 581 609 515H455Q451 557 420 580Q389 603 335 603Q299 603 274 593Q249 583 236 566Q223 548 223 526Q223 501 238 485Q253 468 278 457Q304 447 335 439L399 424Q449 413 489 395Q529 376 559 350Q588 324 604 289Q619 254 619 209Q619 142 585 92Q552 43 488 16Q424 -10 335 -10Z"],"£":[0.644,"M45 110V133Q84 133 107 151Q129 169 127 205L112 485Q107 565 138 622Q169 678 226 708Q283 739 357 739Q420 739 471 715Q522 690 555 646Q589 602 599 540L451 517Q444 561 422 583Q399 606 359 606Q325 606 304 593Q282 580 272 555Q262 530 263 494L272 230Q274 192 255 168Q236 145 205 132Q175 120 142 115Q109 111 83 110Q56 110 45 110ZM44 0V133H433Q446 133 451 139Q457 144 457 157V183H604V155Q604 80 562 40Q521 0 440 0ZM44 314V413H449V314Z"],"¥":[0.575,"M179 728 325 365 217 281 15 728ZM252 368 396 728H561L357 281ZM364 383V0H206V383ZM507 377V286H51V377ZM507 236V145H51V236Z"],"/":[0.394,"M382 762 148 -109H12L246 762Z"],":":[0.343,"M172 -10Q134 -10 109 15Q83 40 83 78Q83 115 109 140Q134 165 172 165Q209 165 235 140Q260 115 260 78Q260 40 235 15Q209 -10 172 -10ZM172 346Q134 346 109 371Q83 396 83 433Q83 471 109 496Q134 521 172 521Q209 521 235 496Q260 471 260 433Q260 396 235 371Q209 346 172 346Z"]," ":[0.228,""],"a":[0.584,"M212 -10Q160 -10 119 8Q78 26 55 62Q31 98 31 152Q31 198 48 229Q64 259 93 279Q121 298 158 308Q195 318 236 321Q283 326 311 330Q340 334 353 344Q367 353 367 370V372Q367 393 357 408Q348 423 330 430Q312 438 287 438Q261 438 241 430Q222 423 209 409Q197 396 191 378L47 400Q59 447 91 481Q124 515 173 534Q223 553 288 553Q335 553 378 542Q421 530 454 508Q487 485 506 450Q525 416 525 369V0H375V76H371Q357 49 335 30Q312 11 282 0Q251 -10 212 -10ZM258 98Q290 98 315 110Q339 123 354 145Q368 167 368 195V250Q361 246 349 243Q337 239 322 236Q308 233 293 231Q279 229 267 227Q241 223 222 215Q203 206 192 192Q182 178 182 158Q182 138 192 125Q202 111 219 105Q236 98 258 98Z"],"b":[0.634,"M376 -9Q333 -9 302 6Q272 20 252 43Q233 65 222 88H215V0H59V728H218V453H222Q232 476 251 499Q271 522 301 538Q332 553 377 553Q436 553 486 522Q536 491 566 429Q596 367 596 272Q596 180 567 118Q538 55 488 23Q438 -9 376 -9ZM324 117Q360 117 384 136Q409 156 421 191Q434 226 434 272Q434 319 421 353Q409 388 385 408Q360 427 324 427Q289 427 265 408Q240 389 227 355Q214 320 214 272Q214 226 227 191Q240 156 265 136Q290 117 324 117Z"],"c":[0.592,"M308 -10Q224 -10 163 25Q103 60 70 123Q37 187 37 271Q37 355 70 419Q103 482 163 517Q224 553 308 553Q359 553 401 540Q443 527 475 502Q507 478 528 443Q548 408 555 365L408 339Q404 361 396 377Q387 394 375 406Q362 418 346 424Q330 430 310 430Q274 430 249 410Q224 391 212 355Q199 320 199 271Q199 224 212 188Q224 152 249 132Q274 112 310 112Q330 112 346 119Q363 125 375 137Q388 149 397 167Q405 185 409 207L556 181Q549 136 528 101Q508 66 476 41Q444 16 401 3Q359 -10 308 -10Z"],"d":[0.634,"M258 -9Q196 -9 146 23Q96 55 67 118Q37 180 37 272Q37 367 68 429Q98 491 148 522Q198 553 257 553Q302 553 333 538Q363 522 383 499Q402 476 412 453H416V728H575V0H418V88H412Q401 65 382 43Q362 20 332 6Q301 -9 258 -9ZM310 117Q344 117 369 136Q394 156 407 191Q420 226 420 272Q420 320 407 355Q394 389 369 408Q345 427 310 427Q274 427 250 408Q225 388 213 353Q200 319 200 272Q200 226 213 191Q225 156 250 136Q274 117 310 117Z"],"e":[0.598,"M310 -10Q225 -10 164 24Q103 58 70 121Q37 184 37 270Q37 355 70 418Q103 482 162 517Q222 553 303 553Q359 553 406 535Q453 518 488 483Q524 448 543 396Q563 344 563 275V233H98V329H486L412 305Q412 345 400 374Q388 404 364 420Q340 436 304 436Q269 436 244 420Q219 403 206 375Q194 347 194 310V242Q194 197 208 167Q223 137 250 121Q277 106 313 106Q337 106 357 113Q377 120 391 134Q405 147 412 167L555 142Q541 96 508 62Q475 27 425 8Q375 -10 310 -10Z"],"f":[0.404,"M373 546V427H10V546ZM104 0V582Q104 642 127 682Q151 722 192 742Q233 762 285 762Q321 762 351 756Q381 751 395 746L368 629Q359 631 346 634Q333 636 319 636Q287 636 274 621Q262 606 262 580V0Z"],"g":[0.636,"M306 -216Q237 -216 185 -198Q133 -181 100 -149Q68 -118 57 -77L194 -45Q200 -60 214 -73Q227 -87 250 -95Q273 -103 306 -103Q360 -103 390 -79Q420 -54 420 -3V96H408Q398 73 379 53Q360 32 330 20Q300 8 258 8Q197 8 147 36Q97 64 67 123Q37 182 37 273Q37 367 68 429Q99 491 149 522Q199 553 258 553Q303 553 334 538Q365 523 384 499Q404 476 414 453H420V546H576V8Q576 -66 542 -116Q507 -166 446 -191Q386 -216 306 -216ZM310 126Q345 126 370 143Q394 161 407 194Q420 228 420 274Q420 321 407 355Q394 390 370 409Q345 427 310 427Q274 427 250 408Q225 389 213 354Q200 320 200 274Q200 228 213 195Q225 162 250 144Q274 126 310 126Z"],"h":[0.629,"M218 314V0H59V728H215V409H203Q224 476 267 514Q311 553 381 553Q438 553 481 528Q523 503 546 456Q570 410 570 347V0H411V318Q411 366 386 394Q361 422 317 422Q288 422 266 409Q243 396 230 372Q218 348 218 314Z"],"i":[0.277,"M59 0V546H218V0ZM138 613Q104 613 79 636Q54 660 54 692Q54 725 79 748Q104 771 138 771Q173 771 198 748Q223 725 223 692Q223 660 198 636Q173 613 138 613Z"],"j":[0.277,"M59 546H218V-26Q218 -91 192 -130Q166 -169 119 -186Q71 -204 6 -204H-27V-82H-6Q30 -82 45 -67Q59 -53 59 -23ZM139 613Q104 613 79 636Q54 660 54 692Q54 725 79 748Q104 771 139 771Q173 771 198 748Q223 725 223 692Q223 660 198 636Q173 613 139 613Z"],"k":[0.586,"M203 152V342H226L393 546H575L342 269H303ZM59 0V728H218V0ZM399 0 245 234 350 346 584 0Z"],"l":[0.277,"M218 728V0H59V728Z"],"m":[0.92,"M59 0V546H206L214 407H203Q215 459 240 491Q265 524 299 539Q332 554 369 554Q428 554 464 516Q500 479 518 397H500Q513 452 541 487Q569 521 607 537Q644 554 686 554Q737 554 776 532Q815 510 838 468Q860 427 860 368V0H702V335Q702 379 679 401Q655 423 620 423Q594 423 575 411Q556 400 546 380Q536 359 536 332V0H384V338Q384 377 361 400Q339 423 303 423Q279 423 259 412Q240 400 229 379Q218 358 218 327V0Z"],"n":[0.629,"M218 314V0H59V546H209L211 409H203Q224 476 267 514Q311 553 381 553Q438 553 481 528Q523 503 546 456Q570 410 570 347V0H411V318Q411 366 386 394Q361 422 317 422Q288 422 266 409Q243 396 230 372Q218 348 218 314Z"],"o":[0.616,"M308 -10Q224 -10 164 25Q103 60 70 123Q37 187 37 271Q37 355 70 419Q103 482 164 517Q224 553 308 553Q392 553 453 517Q513 482 546 419Q579 355 579 271Q579 187 546 123Q513 60 453 25Q392 -10 308 -10ZM308 112Q344 112 368 133Q393 153 405 189Q417 225 417 271Q417 318 405 354Q393 390 368 410Q344 430 308 430Q272 430 248 410Q224 390 211 354Q199 319 199 271Q199 225 211 189Q224 153 248 133Q272 112 308 112Z"],"p":[0.634,"M59 -204V546H215V453H222Q232 476 251 499Q271 522 301 538Q332 553 377 553Q436 553 486 522Q536 491 566 429Q596 367 596 272Q596 180 567 118Q538 55 488 23Q438 -9 376 -9Q333 -9 302 6Q272 20 252 43Q233 65 222 88H218V-204ZM324 117Q360 117 384 136Q409 156 421 191Q434 226 434 272Q434 319 421 353Q409 388 385 408Q360 427 324 427Q289 427 265 408Q240 389 227 355Q214 320 214 272Q214 226 227 191Q240 156 265 136Q290 117 324 117Z"],"q":[0.634,"M575 -204H416V88H412Q401 65 382 43Q362 20 332 6Q301 -9 258 -9Q196 -9 146 23Q96 55 67 118Q37 180 37 272Q37 367 68 429Q98 491 148 522Q198 553 257 553Q302 553 333 538Q363 522 383 499Q402 476 412 453H418V546H575ZM310 117Q344 117 369 136Q394 156 407 191Q420 226 420 272Q420 320 407 355Q394 389 369 408Q345 427 310 427Q274 427 250 408Q225 388 213 353Q200 319 200 272Q200 226 213 191Q225 156 250 136Q274 117 310 117Z"],"r":[0.414,"M59 0V546H213V449H219Q234 501 268 527Q303 553 348 553Q360 553 373 552Q386 550 396 547V408Q385 412 366 414Q347 416 331 416Q298 416 273 402Q247 388 232 363Q218 338 218 304V0Z"],"s":[0.567,"M283 -10Q215 -10 163 9Q110 28 77 65Q44 101 35 153L182 177Q193 140 218 121Q244 103 288 103Q327 103 349 117Q371 131 371 154Q371 174 355 187Q338 199 303 206L208 225Q128 241 89 280Q49 319 49 381Q49 435 78 473Q107 512 160 532Q212 553 284 553Q350 553 399 535Q448 517 478 483Q508 450 518 404L378 381Q370 409 347 425Q323 442 286 442Q253 442 230 428Q207 414 207 391Q207 372 222 359Q236 346 273 338L374 319Q454 303 494 267Q533 230 533 171Q533 116 501 76Q469 35 412 12Q356 -10 283 -10Z"],"t":[0.374,"M342 546V427H10V546ZM84 676H242V164Q242 140 253 128Q264 117 289 117Q297 117 313 119Q328 121 335 123L357 6Q330 -2 305 -5Q279 -8 256 -8Q172 -8 128 33Q84 73 84 149Z"],"u":[0.629,"M248 -7Q191 -7 149 18Q106 43 83 90Q59 136 59 199V546H218V228Q218 179 243 152Q268 124 312 124Q341 124 364 137Q386 150 399 174Q411 198 411 232V546H570V0H420L418 137H426Q405 70 361 32Q318 -7 248 -7Z"],"v":[0.607,"M212 0 13 546H181L267 271Q284 217 296 162Q309 107 321 47H290Q303 107 315 162Q327 217 343 271L429 546H594L394 0Z"],"w":[0.856,"M171 0 11 546H177L221 351Q233 296 246 232Q260 168 272 91H255Q267 167 282 231Q297 296 310 351L357 546H500L545 351Q558 296 573 232Q588 167 601 91H584Q595 167 608 231Q621 295 633 351L677 546H845L684 0H522L464 203Q455 233 447 272Q438 310 430 349Q422 389 414 422H441Q433 389 425 349Q417 310 408 271Q400 233 391 203L333 0Z"],"x":[0.587,"M18 0 229 342 228 219 29 546H198L244 464Q267 421 286 379Q304 336 323 296H266Q286 336 304 379Q323 421 347 464L395 546H561L357 218V340L569 0H400L344 99Q320 141 301 184Q281 227 262 266H319Q301 227 282 184Q264 141 241 99L185 0Z"],"y":[0.61,"M57 -192 92 -75 112 -80Q143 -88 165 -85Q188 -81 201 -67Q215 -52 215 -27L217 -1L13 546H181L267 271Q284 216 294 162Q304 108 317 47H283Q296 108 309 162Q322 217 340 271L431 546H597L367 -61Q350 -105 324 -138Q297 -171 257 -190Q217 -208 159 -208Q128 -208 101 -204Q74 -199 57 -192Z"],"z":[0.577,"M58 0V93L320 416V420H66V546H510V443L265 129V126H519V0Z"],"A":[0.758,"M23 0 269 728H482L735 0H555L446 335Q424 408 401 493Q379 579 356 675H391Q369 578 348 493Q328 407 306 335L201 0ZM184 162V286H575V162Z"],"B":[0.663,"M61 0V728H356Q437 728 491 704Q545 680 573 638Q600 596 600 542Q600 500 583 467Q565 435 535 414Q505 393 467 385V378Q509 376 546 354Q583 333 605 294Q628 255 628 202Q628 144 599 98Q571 53 515 26Q459 0 377 0ZM222 131H342Q404 131 433 155Q462 179 462 219Q462 248 448 271Q433 293 407 305Q381 318 346 318H222ZM222 425H331Q361 425 385 435Q409 446 423 466Q437 486 437 513Q437 552 409 575Q382 598 334 598H222Z"],"C":[0.742,"M384 -10Q287 -10 209 34Q132 78 88 161Q43 245 43 363Q43 483 88 566Q133 650 211 694Q288 737 384 737Q447 737 502 720Q556 702 598 669Q640 635 667 586Q693 537 701 475H539Q534 503 521 525Q508 548 489 563Q469 579 444 587Q418 596 388 596Q333 596 292 568Q251 541 229 489Q207 437 207 363Q207 288 229 236Q252 184 292 158Q333 132 387 132Q417 132 443 140Q468 149 488 164Q508 180 521 202Q534 225 539 253H702Q696 203 673 156Q649 110 609 72Q568 34 512 12Q455 -10 384 -10Z"],"D":[0.722,"M323 0H132V138H316Q382 138 427 161Q473 184 496 234Q519 284 519 364Q519 444 496 494Q472 544 427 567Q382 590 315 590H129V728H324Q434 728 514 684Q593 640 636 559Q679 477 679 364Q679 251 636 169Q593 87 514 44Q434 0 323 0ZM222 728V0H61V728Z"],"E":[0.609,"M61 0V728H557V595H222V432H531V303H222V132H558V0Z"],"F":[0.586,"M61 0V728H548V595H222V402H516V272H222V0Z"],"G":[0.751,"M389 -10Q286 -10 208 35Q130 81 87 164Q43 248 43 363Q43 481 89 565Q134 649 212 693Q290 737 386 737Q448 737 502 719Q555 702 597 669Q639 636 665 591Q691 546 698 492H535Q528 516 515 535Q502 554 484 568Q465 581 441 588Q418 596 389 596Q334 596 293 569Q252 542 229 490Q207 438 207 365Q207 291 229 239Q251 187 292 159Q333 132 390 132Q441 132 477 150Q513 167 531 200Q550 233 550 277L582 272H399V392H706V299Q706 202 665 133Q624 64 553 27Q481 -10 389 -10Z"],"H":[0.748,"M61 0V728H222V438H526V728H686V0H526V306H222V0Z"],"I":[0.283,"M222 728V0H61V728Z"],"J":[0.587,"M279 -10Q162 -10 96 50Q30 110 30 221V264H190V218Q190 169 214 144Q238 118 279 118Q320 118 344 144Q367 169 367 219V728H526V221Q526 110 460 50Q395 -10 279 -10Z"],"K":[0.729,"M181 156V299Q203 341 224 376Q245 410 270 446Q296 481 331 524L501 728H695L389 368L375 373ZM61 0V728H222V539L219 348L222 269V0ZM515 0 309 320 410 439 704 0Z"],"L":[0.565,"M61 0V728H222V132H531V0Z"],"M":[0.938,"M61 0V728H310L415 419Q423 394 433 354Q442 315 452 269Q462 223 471 180Q480 137 485 105H454Q460 136 468 179Q476 222 486 268Q496 314 506 354Q516 394 523 419L627 728H876V0H715V328Q715 352 716 389Q717 426 718 469Q719 512 720 556Q721 600 721 638H731Q722 596 711 551Q699 507 688 464Q677 422 666 387Q656 352 648 328L536 0H402L288 328Q281 351 270 386Q260 421 248 464Q236 506 225 551Q213 596 203 638H215Q215 601 216 558Q217 514 219 471Q220 427 221 390Q222 353 222 328V0Z"],"N":[0.764,"M61 0V728H239L455 379Q474 349 493 315Q511 280 530 239Q548 197 567 145H552Q548 185 545 232Q542 279 540 324Q538 368 538 398V728H703V0H524L327 318Q303 357 283 393Q263 430 242 473Q222 516 193 575H213Q216 523 219 474Q222 425 224 384Q226 344 226 318V0Z"],"O":[0.771,"M386 -10Q289 -10 211 34Q133 78 88 161Q43 245 43 363Q43 483 88 566Q133 650 211 694Q289 737 386 737Q483 737 561 694Q638 650 683 566Q729 483 729 363Q729 244 683 161Q638 77 561 34Q483 -10 386 -10ZM386 132Q441 132 481 159Q521 185 543 237Q565 289 565 363Q565 439 543 490Q521 542 481 569Q441 596 386 596Q331 596 291 569Q251 542 229 490Q207 438 207 363Q207 289 229 237Q251 185 291 159Q331 132 386 132Z"],"P":[0.65,"M61 0V728H352Q435 728 493 696Q552 664 583 608Q615 552 615 479Q615 405 583 350Q551 295 491 263Q432 232 348 232H164V361H320Q363 361 392 376Q420 391 434 417Q449 444 449 479Q449 515 434 541Q420 567 392 582Q363 596 320 596H222V0Z"],"Q":[0.779,"M337 255H470L535 173L603 93L725 -59H577L493 44L448 108ZM386 -10Q289 -10 211 34Q133 78 88 161Q43 245 43 363Q43 483 88 566Q133 650 211 694Q289 737 386 737Q483 737 561 694Q638 650 683 566Q729 483 729 363Q729 244 683 161Q638 77 561 34Q483 -10 386 -10ZM386 132Q441 132 481 159Q521 185 543 237Q565 289 565 363Q565 439 543 490Q521 542 481 569Q441 596 386 596Q331 596 291 569Q251 542 229 490Q207 438 207 363Q207 289 229 237Q251 185 291 159Q331 132 386 132Z"],"R":[0.66,"M61 0V728H352Q435 728 493 698Q552 669 583 615Q615 561 615 488Q615 415 583 362Q551 310 491 283Q432 255 348 255H157V383H320Q363 383 392 395Q420 407 434 430Q449 453 449 488Q449 524 434 548Q420 572 392 584Q363 596 320 596H222V0ZM463 0 286 332H459L641 0Z"],"S":[0.658,"M335 -10Q246 -10 180 17Q114 44 77 98Q40 152 38 233H193Q196 197 214 173Q232 149 263 136Q294 124 333 124Q371 124 399 135Q427 146 442 165Q457 184 457 210Q457 233 443 248Q429 264 402 276Q375 287 335 297L257 315Q164 338 111 386Q57 434 57 515Q57 582 94 632Q130 682 192 710Q255 737 336 737Q419 737 480 709Q541 681 575 631Q608 581 609 515H455Q451 557 420 580Q389 603 335 603Q299 603 274 593Q249 583 236 566Q223 548 223 526Q223 501 238 485Q253 468 278 457Q304 447 335 439L399 424Q449 413 489 395Q529 376 559 350Q588 324 604 289Q619 254 619 209Q619 142 585 92Q552 43 488 16Q424 -10 335 -10Z"],"T":[0.672,"M35 595V728H638V595H417V0H256V595Z"],"U":[0.729,"M365 -10Q274 -10 205 23Q137 57 99 117Q61 177 61 257V728H222V270Q222 230 240 198Q258 167 290 149Q322 131 365 131Q408 131 440 149Q472 167 490 198Q508 230 508 270V728H668V257Q668 177 630 117Q592 57 524 23Q456 -10 365 -10Z"],"V":[0.758,"M276 0 23 728H203L312 393Q334 320 356 237Q378 153 401 58H366Q389 154 409 237Q430 320 452 393L557 728H735L488 0Z"],"W":[1.048,"M218 0 23 728H200L278 388Q289 341 297 287Q306 233 314 179Q323 124 331 76H301Q311 124 319 179Q328 233 338 287Q347 341 358 388L442 728H607L689 388Q701 341 710 287Q720 233 729 179Q738 124 747 76H717Q725 124 733 179Q742 233 751 287Q759 341 770 388L848 728H1025L830 0H647L556 354Q540 420 529 496Q518 572 504 650H544Q528 574 519 498Q509 423 492 354L401 0Z"],"X":[0.75,"M24 0 328 431V309L49 728H235L310 612Q332 577 346 549Q361 520 372 494Q384 468 399 441H354Q369 468 381 494Q393 520 408 549Q422 577 445 612L520 728H702L429 318V434L725 0H535L439 146Q419 177 407 198Q395 220 385 238Q376 257 363 280H387Q374 258 365 239Q355 220 343 198Q330 177 310 146L210 0Z"],"Y":[0.742,"M293 0V269L23 728H212L330 503Q348 469 362 436Q376 403 391 358H359Q373 404 386 437Q400 470 416 503L531 728H718L453 269V0Z"],"Z":[0.671,"M55 0V94L344 497Q372 536 406 576Q440 615 476 654L487 602Q437 597 387 596Q338 595 288 595H54V728H617V633L333 237Q304 196 268 155Q232 114 196 74L184 126Q237 130 289 131Q342 132 394 132H618V0Z"],"°":[0.46,"M231 381Q182 381 142 405Q102 428 78 468Q55 508 55 556Q55 605 78 645Q102 685 142 708Q182 732 230 732Q279 732 319 708Q358 685 382 645Q406 605 406 556Q406 508 382 468Q358 428 319 405Q279 381 231 381ZM230 485Q250 485 266 495Q283 504 292 520Q302 537 302 556Q302 576 292 592Q283 608 266 618Q250 628 230 628Q211 628 194 618Q178 608 169 592Q159 576 159 556Q159 537 169 521Q178 504 194 495Q211 485 230 485Z"],"²":[0.463,"M55 435V520L231 643Q251 657 263 668Q276 678 282 688Q288 698 288 709Q288 731 270 743Q251 755 222 755Q194 755 177 745Q160 734 160 713H46Q46 775 95 810Q143 846 222 846Q308 846 357 811Q406 777 406 721Q406 704 402 685Q397 667 382 647Q368 627 337 604Q306 581 254 555L221 533V529H415V435Z"],"³":[0.477,"M236 430Q186 430 143 446Q100 463 73 492Q47 522 46 560H169Q169 544 188 535Q207 525 236 525Q266 525 284 536Q302 547 302 565Q302 584 284 596Q265 607 234 607H179V673H234Q261 673 279 685Q296 696 296 715Q296 733 280 743Q264 752 236 752Q207 752 189 743Q171 734 170 719H55Q55 757 80 785Q104 814 146 830Q187 846 237 846Q289 846 329 830Q368 814 390 786Q413 759 413 723Q413 691 385 670Q358 649 315 645V642Q375 636 403 613Q431 590 431 553Q431 517 406 489Q381 461 337 445Q293 430 236 430Z"]}`),"Source Serif 4":JSON.parse(`{"0":[0.573,"M287 -14Q217 -14 158 20Q100 54 65 127Q30 200 30 313Q30 428 65 502Q100 575 158 611Q217 646 287 646Q358 646 416 612Q474 577 510 505Q545 432 545 317Q545 204 510 130Q474 56 416 21Q358 -14 287 -14ZM287 47Q309 47 325 60Q341 73 351 103Q362 133 368 185Q374 237 374 315Q374 394 368 446Q362 499 351 529Q341 559 325 572Q309 585 287 585Q265 585 248 572Q232 559 222 529Q211 500 206 447Q201 395 201 315Q201 237 206 185Q211 133 222 103Q232 73 248 60Q265 47 287 47Z"],"1":[0.573,"M79 0V62L223 77H352L499 62V0ZM202 0Q202 42 202 84Q203 126 203 167Q203 209 203 250V518L105 507V574L342 637L381 632L379 427V250Q379 209 380 167Q380 126 380 84Q380 42 381 0Z"],"2":[0.573,"M54 0V98Q89 129 124 160Q158 192 191 224Q242 275 275 315Q307 356 322 393Q337 431 337 471Q337 530 308 560Q280 589 228 589Q202 589 180 586Q158 582 136 574L219 617L204 515Q199 484 187 464Q176 445 159 437Q141 428 121 428Q94 428 76 442Q57 456 49 477Q55 532 87 569Q118 607 169 626Q221 646 284 646Q360 646 411 624Q461 601 487 562Q512 522 512 471Q512 422 488 379Q463 336 413 293Q362 251 284 204Q260 190 237 177Q214 164 192 152Q169 140 147 129L162 160V133H523V0Z"],"3":[0.573,"M268 -14Q167 -14 112 26Q57 67 44 144Q52 172 70 186Q89 199 112 199Q144 199 165 181Q186 163 191 114L201 14L147 56Q164 50 182 47Q199 44 221 44Q268 44 298 59Q328 73 343 103Q357 132 357 173Q357 212 343 240Q328 268 300 282Q271 296 227 296H191V359H224Q265 359 292 371Q319 384 333 410Q346 436 346 477Q346 517 334 541Q323 565 299 577Q276 589 242 589Q221 589 203 586Q185 583 166 578L231 618L217 525Q211 487 190 470Q170 453 138 453Q114 453 97 464Q81 475 74 496Q81 546 109 580Q137 614 181 630Q226 646 284 646Q363 646 414 626Q465 606 491 570Q517 534 517 489Q517 448 494 414Q471 380 426 359Q381 337 313 332V330Q392 326 440 306Q489 287 512 252Q534 217 534 166Q534 115 505 74Q475 34 416 10Q356 -14 268 -14Z"],"4":[0.573,"M289 -11V166L292 190V526H258L308 550L199 366L74 207L92 276V233H549V122H21V215L314 637H451V-11Z"],"5":[0.573,"M261 -14Q162 -14 106 28Q50 70 42 148Q50 172 68 185Q86 198 111 198Q145 198 164 178Q183 158 189 113L198 19L154 56Q173 50 190 47Q208 43 228 43Q266 43 295 60Q324 77 340 107Q355 137 355 177Q355 221 342 252Q328 282 300 298Q273 313 233 313Q205 313 185 310Q165 306 145 300L102 322L122 632H512V501H140L189 598L171 339L157 351Q184 370 218 379Q251 389 290 389Q369 389 425 366Q481 343 510 299Q539 254 539 190Q539 126 505 80Q472 34 409 10Q347 -14 261 -14Z"],"6":[0.573,"M293 -14Q213 -14 153 16Q94 46 61 108Q28 169 28 258Q28 336 60 404Q92 471 152 522Q213 574 298 606Q383 638 489 646L497 587Q418 570 363 541Q308 511 273 470Q239 428 224 371Q208 315 208 241Q208 168 219 126Q230 84 249 65Q268 47 293 47Q316 47 333 62Q350 77 360 109Q370 141 370 190Q370 251 348 284Q327 317 286 317Q258 317 234 308Q209 299 186 277L164 313L201 312Q230 354 270 375Q310 397 365 397Q423 397 464 372Q504 348 524 306Q545 265 545 211Q545 157 526 115Q508 73 474 44Q440 15 394 0Q348 -14 293 -14Z"],"7":[0.573,"M118 0 113 23 451 522 445 472 438 501H57V632H522V549L292 0Z"],"8":[0.573,"M273 -14Q193 -14 141 4Q88 23 61 57Q35 92 35 136Q35 175 55 205Q75 234 115 256Q154 278 214 288L227 311L265 294Q239 270 221 247Q204 224 195 199Q186 174 186 145Q186 113 198 91Q211 69 232 57Q254 46 285 46Q332 46 356 71Q381 96 381 134Q381 162 365 184Q349 206 314 228Q280 250 222 274Q171 296 134 323Q97 350 76 386Q55 421 55 466Q55 520 85 561Q115 601 170 623Q224 646 297 646Q367 646 416 627Q465 609 491 577Q517 545 517 505Q517 471 499 445Q481 419 446 400Q411 381 356 367L341 341L310 363Q341 400 357 431Q373 462 373 500Q373 527 363 546Q353 566 334 576Q316 587 290 587Q266 587 247 577Q228 568 218 551Q208 535 208 510Q208 485 220 464Q233 443 264 422Q296 402 353 378Q412 353 454 323Q496 294 519 256Q541 218 541 170Q541 114 511 72Q481 30 421 8Q360 -14 273 -14Z"],"9":[0.573,"M94 -16 82 43Q159 62 213 91Q268 120 301 160Q334 200 350 254Q366 308 366 376Q366 458 356 503Q346 549 327 567Q309 585 283 585Q259 585 240 570Q222 555 212 524Q202 493 202 447Q202 405 213 376Q224 347 246 331Q268 316 300 316Q325 316 345 322Q364 329 382 344L396 311L367 312Q346 280 311 260Q276 240 222 240Q166 240 122 262Q77 285 52 328Q27 371 27 429Q27 478 45 519Q64 559 99 587Q133 615 180 631Q227 646 282 646Q365 646 424 615Q484 584 516 523Q547 462 547 374Q547 295 517 228Q486 162 427 111Q368 61 284 28Q201 -5 94 -16Z"],".":[0.313,"M156 -13Q116 -13 88 15Q61 42 61 82Q61 123 88 151Q116 179 156 179Q197 179 225 151Q253 123 253 82Q253 42 225 15Q197 -13 156 -13Z"],",":[0.313,"M73 -177 49 -126Q84 -110 109 -92Q135 -74 151 -52Q168 -30 178 1L190 -31L142 -5Q101 3 82 25Q63 48 63 81Q63 120 90 147Q116 173 161 173Q183 173 201 167Q219 161 235 149Q244 126 248 105Q251 83 251 59Q251 -8 227 -54Q202 -100 162 -130Q122 -159 73 -177Z"],"%":[0.973,"M200 241Q154 241 115 263Q75 285 52 332Q28 378 28 452Q28 526 52 574Q75 621 115 644Q154 668 200 668Q248 668 288 645Q327 622 351 576Q375 529 375 454Q375 381 351 334Q327 286 288 264Q248 241 200 241ZM201 283Q221 283 233 297Q245 311 251 348Q257 385 257 453Q257 523 251 559Q245 596 233 610Q221 625 201 625Q183 625 171 611Q158 597 152 560Q146 523 146 453Q146 385 152 348Q158 311 171 297Q183 283 201 283ZM281 -30 232 3 694 661 743 627ZM772 -8Q726 -8 687 14Q647 36 624 83Q600 129 600 203Q600 277 624 325Q647 372 687 395Q726 419 772 419Q820 419 860 396Q900 373 923 327Q947 280 947 205Q947 132 923 85Q900 37 860 15Q820 -8 772 -8ZM773 34Q793 34 805 48Q817 62 823 99Q829 136 829 204Q829 274 823 310Q817 347 805 361Q793 376 773 376Q755 376 743 362Q731 348 724 311Q718 274 718 204Q718 136 724 99Q731 62 743 48Q755 34 773 34Z"],"+":[0.566,"M234 72V568H333V72ZM527 274H40V368H527Z"],"-":[0.355,"M44 216V318H311V216Z"],"−":[0.566,"M527 274H40V368H527Z"],"×":[0.566,"M450 87 48 490 117 560 519 157ZM519 491 117 88 48 156 450 559Z"],"€":[0.566,"M346 -13Q267 -13 205 23Q142 58 107 130Q72 203 72 315Q72 428 108 500Q145 573 209 609Q272 644 350 644Q404 644 446 629Q487 614 512 586Q538 557 544 516Q540 486 523 472Q506 457 481 457Q462 457 446 465Q430 472 419 490Q409 508 403 537L392 609L476 576Q448 585 427 587Q406 589 383 589Q336 589 304 562Q272 534 256 474Q239 414 239 317Q239 222 257 161Q274 100 308 71Q342 42 392 42Q413 42 432 45Q451 48 476 55L394 21L405 94Q410 124 421 142Q431 159 448 167Q464 174 483 174Q508 174 524 159Q541 144 545 116Q538 75 513 46Q487 18 445 2Q402 -13 346 -13ZM19 357V416H422V357ZM19 219V278H422V219Z"],"$":[0.566,"M268 -13Q203 -13 157 4Q112 21 85 51Q59 82 54 125Q60 153 76 167Q91 181 116 181Q136 181 150 175Q164 168 173 154Q181 141 185 117L200 28L123 67Q145 59 164 54Q184 48 206 45Q228 43 254 43Q299 43 329 55Q359 68 374 91Q389 114 389 143Q389 171 378 189Q368 206 345 219Q321 232 282 245L256 254Q194 274 150 301Q106 328 82 366Q59 405 59 456Q59 515 88 557Q118 599 170 622Q222 644 292 644Q352 644 396 629Q440 614 467 584Q493 555 501 514Q496 485 481 470Q466 456 441 456Q423 456 407 462Q392 468 382 483Q372 499 367 526L354 608L429 568Q407 575 387 580Q367 584 347 586Q326 589 306 589Q250 589 219 566Q188 543 188 498Q188 460 213 438Q238 416 292 399L318 390Q387 369 432 341Q476 313 499 275Q521 237 521 184Q521 124 489 80Q457 36 401 11Q344 -13 268 -13ZM251 -113V315H312V-113ZM259 317V740H321V317Z"],"£":[0.567,"M65 276V335H431V276ZM54 0V108Q88 129 110 151Q132 174 143 200Q154 225 154 252Q154 284 143 307Q133 330 120 351Q106 372 96 400Q86 427 86 468Q86 522 115 561Q144 601 194 623Q245 644 310 644Q372 644 415 626Q457 608 482 577Q506 545 512 502Q506 477 491 463Q476 449 450 449Q431 449 416 456Q401 463 390 480Q379 498 373 531L357 611L438 581Q410 587 388 589Q365 591 341 591Q292 591 263 560Q233 530 233 472Q233 442 238 418Q242 394 248 372Q254 350 258 329Q262 308 262 284Q262 246 248 215Q235 184 207 162Q179 140 136 127L153 154V131H512V0Z"],"¥":[0.566,"M347 244H224L31 632H213L340 320H330L352 394L455 632H535ZM108 563 8 570V632H303V570L198 563ZM248 69H323L457 62V0H113V62ZM206 180V309H364V179Q364 151 364 124Q364 97 365 67Q365 37 365 0H204Q206 38 206 68Q206 97 206 124Q206 151 206 180ZM444 563 367 570V632H558V570L486 563ZM74 139V198H497V139ZM74 267V327H497V267Z"],"/":[0.396,"M9 -160 273 710H388L122 -160Z"],":":[0.313,"M156 -13Q116 -13 88 15Q61 42 61 82Q61 123 88 151Q116 179 156 179Q197 179 225 151Q253 123 253 82Q253 42 225 15Q197 -13 156 -13ZM156 321Q116 321 88 348Q61 376 61 415Q61 456 88 484Q116 512 156 512Q197 512 225 484Q253 456 253 415Q253 376 225 348Q197 321 156 321Z"]," ":[0.217,""],"a":[0.574,"M169 -15Q109 -15 72 20Q35 55 35 115Q35 155 52 185Q70 215 113 240Q156 264 231 282Q256 289 282 295Q307 301 332 307Q357 314 382 320V276Q354 268 323 259Q293 250 265 241Q239 234 223 220Q206 207 199 189Q192 171 192 150Q192 118 211 100Q230 83 262 83Q278 83 293 87Q308 92 324 101Q340 110 360 123L365 71H319Q301 49 282 29Q263 9 236 -3Q210 -15 169 -15ZM451 -15Q396 -15 366 12Q336 39 327 87L322 88V351Q322 390 313 413Q305 436 286 446Q267 456 237 456Q214 456 193 453Q171 449 147 440L204 489L201 414Q200 359 177 336Q154 314 124 314Q94 314 76 328Q57 342 50 370Q57 438 119 476Q181 515 288 515Q358 515 403 495Q449 475 471 434Q493 393 493 328V109Q493 94 500 86Q507 78 520 78Q530 78 538 81Q546 84 556 91L576 53Q558 21 526 3Q495 -15 451 -15Z"],"b":[0.646,"M29 0V56L88 70Q88 94 88 119Q88 144 88 169Q89 194 89 215V617L24 631V681L224 720L262 715L260 577L257 417L262 410V88L259 86L236 -11ZM408 -14Q368 -14 339 -2Q311 10 291 33Q272 55 256 85H214L219 154Q247 122 273 103Q299 84 332 84Q362 84 385 102Q408 119 420 155Q432 191 432 248Q432 334 405 372Q379 410 333 410Q310 410 288 398Q267 387 249 371Q231 355 214 339L210 417H262Q282 449 303 471Q325 493 353 504Q381 515 417 515Q473 515 518 484Q562 454 588 395Q613 336 613 251Q613 168 585 108Q558 48 511 17Q465 -14 408 -14Z"],"c":[0.537,"M298 -14Q218 -14 159 17Q99 48 67 105Q34 163 34 243Q34 327 68 388Q102 448 164 482Q225 515 304 515Q364 515 408 497Q451 479 478 449Q505 419 513 383Q508 352 490 334Q472 316 442 316Q409 316 386 339Q364 362 361 408L353 485L430 438Q409 447 388 452Q367 458 339 458Q304 458 276 437Q248 416 232 374Q215 332 215 268Q215 208 233 168Q251 127 282 107Q313 86 354 86Q380 86 401 93Q422 100 439 112Q456 123 469 139L514 102Q496 71 468 45Q440 18 398 2Q356 -14 298 -14Z"],"d":[0.637,"M232 -14Q174 -14 129 16Q84 46 59 104Q34 162 34 247Q34 331 62 391Q91 451 138 483Q186 515 242 515Q282 515 308 502Q335 490 354 469Q373 447 387 421H431L426 353Q400 382 375 398Q350 414 318 414Q287 414 264 397Q240 379 228 343Q215 307 215 250Q215 195 227 160Q239 124 262 107Q285 89 316 89Q349 89 377 108Q404 127 427 158L433 90H388Q371 60 350 37Q329 13 300 -1Q271 -14 232 -14ZM402 -9 387 90 383 92V409L391 415L387 616L317 631V681L521 720L559 715L557 577V69L612 57V0Z"],"e":[0.549,"M303 -14Q222 -14 162 16Q102 46 68 104Q34 163 34 245Q34 329 68 390Q102 450 160 482Q219 515 295 515Q364 515 414 488Q465 461 492 413Q520 364 520 300Q520 280 518 266Q516 252 512 237H143V291H331Q350 302 356 316Q362 330 362 357Q362 390 354 412Q345 434 330 445Q315 456 294 456Q269 456 250 439Q232 422 222 381Q212 340 212 269Q212 207 231 166Q251 125 284 105Q318 85 358 85Q399 85 428 99Q457 114 479 139L523 106Q501 70 471 42Q441 14 400 0Q359 -14 303 -14Z"],"f":[0.383,"M32 0V60L127 70H244L345 60V0ZM91 0Q92 36 92 72Q92 108 92 144Q93 180 93 215V418H28V483L143 499L93 465L95 488Q101 539 113 573Q126 606 143 630Q161 654 180 672Q211 700 253 716Q295 731 342 731Q397 731 432 714Q468 696 480 657Q479 625 461 605Q443 585 408 585Q378 585 358 601Q338 617 319 653L291 708L306 701H307L317 706Q311 702 304 697Q297 693 291 683Q282 669 277 651Q272 632 268 606Q265 580 265 543Q264 505 265 455V215Q265 180 266 144Q266 108 266 72Q266 36 267 0ZM189 418V494H366V418Z"],"g":[0.594,"M242 -229Q166 -229 117 -214Q68 -199 43 -173Q18 -147 18 -113Q18 -83 37 -62Q56 -41 90 -28Q125 -15 173 -9L183 -16Q173 -23 165 -35Q157 -46 153 -59Q148 -72 148 -89Q148 -112 161 -129Q174 -146 202 -156Q229 -165 273 -165Q322 -165 355 -155Q388 -146 405 -128Q423 -111 423 -88Q423 -62 406 -47Q389 -31 349 -31H218Q195 -31 177 -30Q159 -29 143 -27V2Q98 9 71 30Q45 51 45 89Q45 126 73 151Q101 176 150 191V223L197 214Q186 201 179 189Q173 177 173 159Q173 138 188 126Q204 115 239 115H358Q431 115 476 96Q520 78 540 46Q560 13 560 -28Q560 -72 536 -109Q512 -146 469 -173Q426 -199 368 -214Q311 -229 242 -229ZM264 186Q192 186 142 206Q91 226 65 263Q39 299 39 348Q39 397 65 435Q91 472 140 494Q189 515 261 515Q314 515 351 504Q388 493 412 474Q436 455 448 430L464 428Q474 413 480 394Q486 375 486 350Q486 302 461 265Q436 228 387 207Q337 186 264 186ZM265 239Q287 239 301 252Q316 266 322 290Q329 315 329 351Q329 387 322 412Q316 437 301 450Q287 462 265 462Q242 462 228 450Q214 437 207 412Q200 387 200 351Q200 315 207 290Q213 266 227 252Q241 239 265 239ZM421 406V441H449L536 523L578 518V406Z"],"h":[0.663,"M29 0V60L129 70H216L311 60V0ZM87 0Q88 30 88 67Q88 104 88 143Q89 182 89 215V616L24 631V681L224 720L262 715L260 577L259 389L262 382V215Q262 182 262 143Q262 104 263 67Q263 30 263 0ZM360 0V60L452 70H539L642 60V0ZM410 0Q410 30 410 67Q411 104 411 142Q411 181 411 216V320Q411 364 397 382Q383 399 350 399Q331 399 311 392Q292 385 271 371Q251 356 230 336L226 403H265Q287 438 310 462Q334 487 364 501Q394 515 433 515Q503 515 544 471Q585 426 585 341V216Q585 181 585 142Q585 104 586 67Q586 30 586 0Z"],"i":[0.345,"M32 0V60L131 70H218L321 60V0ZM89 0Q90 30 90 67Q90 104 90 143Q91 182 91 215V267Q91 302 90 330Q90 358 89 388L25 392V446L227 507L266 502L264 360V215Q264 182 264 143Q265 104 265 67Q265 30 266 0ZM174 576Q136 576 111 599Q85 623 85 660Q85 696 111 721Q136 745 174 745Q213 745 239 721Q264 696 264 660Q264 624 239 600Q213 576 174 576Z"],"j":[0.328,"M32 -234Q-4 -234 -29 -225Q-55 -216 -70 -199Q-86 -182 -93 -159Q-86 -123 -66 -104Q-47 -84 -15 -84Q15 -84 34 -102Q52 -119 64 -151L83 -200L68 -195H90L79 -192Q83 -180 86 -169Q88 -158 90 -141Q93 -110 91 -71Q88 -32 85 18Q82 68 82 130V268Q82 303 82 331Q81 358 80 388L16 392V446L218 507L257 502L255 361V73Q255 12 249 -30Q243 -72 230 -102Q218 -133 197 -157Q165 -196 123 -215Q80 -234 32 -234ZM166 576Q128 576 102 600Q77 624 77 660Q77 697 102 721Q128 745 166 745Q204 745 230 721Q256 697 256 660Q256 624 230 600Q204 576 166 576Z"],"k":[0.646,"M28 0V60L129 70H215L318 60V0ZM87 0Q88 22 88 48Q88 75 88 104Q89 134 89 163Q89 191 89 215V616L24 631V681L226 720L264 715L262 577V219Q262 194 262 164Q262 135 262 105Q262 75 263 48Q263 22 263 0ZM183 135V227H231L363 365L497 494H598ZM422 0 301 268 418 375 578 68 636 60V0ZM351 442V500H615V442L493 428L468 427Z"],"l":[0.348,"M28 0V60L131 70H215L322 60V0ZM87 0Q88 36 88 72Q88 108 88 144Q89 180 89 215V616L24 631V681L226 720L264 715L262 577V215Q262 180 262 144Q262 108 263 72Q263 36 263 0Z"],"m":[0.971,"M31 0V60L132 70H218L311 60V0ZM89 0Q89 30 89 67Q90 104 90 143Q90 182 90 215V272Q90 296 90 315Q91 334 90 351Q90 368 89 388L25 392V446L209 507L245 502L257 395L265 394V215Q265 182 265 143Q265 104 265 67Q266 30 266 0ZM357 0V60L447 70H534L627 60V0ZM405 0Q405 30 406 67Q406 104 406 142Q406 181 406 216V315Q406 361 393 380Q379 399 345 399Q325 399 305 392Q284 384 265 371Q245 357 227 340L226 404H260Q281 435 305 460Q330 485 360 500Q391 515 429 515Q502 515 540 471Q578 428 578 343V215Q578 181 579 142Q579 104 579 67Q579 30 580 0ZM673 0V60L761 70H848L950 60V0ZM720 0Q720 30 720 67Q721 104 721 142Q721 181 721 215V315Q721 363 707 381Q693 399 660 399Q640 399 620 392Q600 385 581 372Q561 359 541 340L538 403H573Q597 438 621 463Q646 488 675 502Q705 515 742 515Q818 515 855 471Q893 427 893 339V215Q893 181 893 142Q894 104 894 67Q894 30 895 0Z"],"n":[0.664,"M31 0V60L132 70H218L313 60V0ZM89 0Q89 30 89 67Q90 104 90 143Q90 182 90 215V272Q90 296 90 315Q90 334 89 351Q89 368 89 388L25 392V446L209 507L245 502L257 395L265 394V215Q265 182 265 143Q265 104 265 67Q266 30 266 0ZM361 0V60L454 70H540L644 60V0ZM411 0Q411 30 412 67Q412 104 412 142Q412 181 412 216V320Q412 363 398 381Q384 399 351 399Q333 399 312 393Q292 387 271 373Q250 359 230 340L227 408H262Q288 442 313 465Q337 489 368 502Q398 515 435 515Q506 515 546 471Q586 428 586 343V216Q586 181 586 142Q587 104 587 67Q587 30 588 0Z"],"o":[0.606,"M302 -14Q225 -14 164 17Q103 48 69 107Q34 167 34 250Q34 334 70 393Q106 453 167 484Q228 515 302 515Q376 515 438 485Q499 454 535 396Q572 337 572 252Q572 168 537 108Q501 48 441 17Q380 -14 302 -14ZM302 48Q331 48 351 68Q370 88 380 131Q391 175 391 249Q391 322 380 367Q370 411 351 432Q331 452 302 452Q274 452 255 432Q235 412 225 368Q215 324 215 251Q215 178 225 133Q235 88 255 68Q274 48 302 48Z"],"p":[0.647,"M30 -223V-162L132 -152H229L336 -162V-223ZM88 -223Q89 -182 89 -144Q89 -106 89 -71Q90 -35 90 -1V272Q90 296 89 315Q89 334 89 351Q89 368 88 388L24 392V446L211 507L245 502L257 413L263 404V89L258 83L262 -7Q262 -39 262 -74Q262 -109 262 -146Q263 -183 263 -223ZM408 -14Q368 -14 340 -2Q312 10 292 32Q272 55 257 84H214L219 154Q246 122 272 103Q298 84 332 84Q363 84 385 102Q407 119 420 155Q433 191 433 248Q433 334 406 372Q379 410 334 410Q309 410 287 398Q265 387 247 371Q229 355 214 338L210 410H258Q276 440 298 464Q320 488 349 501Q378 515 418 515Q474 515 518 485Q563 454 588 396Q614 337 614 251Q614 167 586 108Q558 48 512 17Q466 -14 408 -14Z"],"q":[0.63,"M310 -223V-162L417 -152H515L614 -162V-223ZM232 -14Q174 -14 129 16Q84 46 59 104Q34 162 34 246Q34 332 62 391Q90 451 139 483Q188 515 249 515Q285 515 312 503Q340 491 360 470Q380 450 397 422H434L429 355Q401 386 375 400Q349 414 319 414Q287 414 263 396Q240 379 227 342Q215 306 215 249Q215 195 227 160Q239 124 262 107Q285 89 316 89Q351 89 377 109Q404 128 427 158L433 89H388Q371 58 350 34Q328 11 300 -2Q271 -14 232 -14ZM384 -223Q385 -189 385 -155Q385 -121 385 -87Q386 -52 386 -19L390 83L384 90V423L387 424L505 510L559 505L557 372V-9Q557 -45 558 -80Q558 -116 558 -152Q558 -188 559 -223Z"],"r":[0.502,"M29 0V60L131 70H234L347 60V0ZM88 0Q88 30 88 67Q89 104 89 143Q89 182 89 215V273Q89 297 89 315Q89 334 88 351Q88 368 88 388L23 392V446L208 507L244 502L255 375L263 374V215Q263 182 263 143Q263 104 264 67Q264 30 264 0ZM249 276 229 366H268Q281 417 300 449Q320 481 347 496Q373 512 403 512Q440 512 464 492Q488 471 494 434Q492 395 469 371Q447 347 413 347Q387 347 367 359Q348 371 330 394L312 419L361 409Q321 392 292 357Q262 322 249 276Z"],"s":[0.489,"M220 -14Q165 -14 118 -3Q71 8 36 26L39 149H124L144 24L95 23V74Q121 61 151 53Q181 46 217 46Q248 46 267 53Q287 61 296 74Q306 87 306 106Q306 131 287 146Q268 162 218 176L179 188Q137 201 105 221Q72 242 54 273Q37 303 37 346Q37 396 63 434Q89 472 140 494Q190 515 260 515Q306 515 348 505Q390 495 428 477L420 366H335L314 486H363V432Q339 444 315 449Q292 454 261 454Q224 454 203 440Q183 426 183 399Q183 377 202 362Q220 347 270 332L309 320Q356 307 390 285Q423 263 441 232Q458 201 458 158Q458 104 429 65Q400 26 347 6Q294 -14 220 -14Z"],"t":[0.382,"M165 418V494H357V418ZM231 -14Q159 -14 118 21Q77 57 77 137Q77 163 77 186Q77 210 77 236V418H13V483L130 499L76 461L148 639H256L247 472L251 462V146Q251 113 266 97Q281 82 306 82Q321 82 333 86Q344 90 355 95L379 51Q368 35 349 20Q330 4 300 -5Q270 -14 231 -14Z"],"u":[0.657,"M228 -14Q158 -14 118 28Q78 70 79 163L82 443L121 400L18 424V476L218 505L255 499L253 360V178Q253 135 269 118Q285 100 314 100Q334 100 355 109Q375 117 395 132Q414 147 433 164L444 112H411Q391 76 365 47Q338 18 305 2Q272 -14 228 -14ZM419 -11 409 106 402 106 403 409 342 424V474L539 505L577 499L576 360V69L636 56V0Z"],"v":[0.585,"M238 -1 36 500H228L350 131H347L367 235L457 500H543L345 -1ZM7 442V500H314V442L223 427H100ZM371 442V500H575V442L487 428H462Z"],"w":[0.869,"M207 -1 34 500H218L320 128H320L330 220L421 500H540L651 131H652L665 232L744 500H828L650 -1H542L428 368H430L421 291L323 -1ZM7 442V500H294V442L187 428H107ZM343 442V500H616V442L525 430H451ZM667 442V500H860V442L776 430H753Z"],"x":[0.606,"M16 0V60L108 67H146L219 60V0ZM33 3 259 300 300 248H269L200 122L127 3ZM280 0V60L390 70H483L591 60V0ZM351 223 314 270H340L404 386L473 494H563ZM376 0 234 219 34 500H235L368 295L580 0ZM21 442V500H327V442L233 428H125ZM381 442V500H574V442L486 428H455Z"],"y":[0.6,"M136 -234Q103 -234 78 -224Q52 -214 37 -197Q22 -180 18 -158Q25 -123 46 -105Q68 -87 102 -87Q129 -87 152 -101Q174 -115 189 -144L213 -188L178 -188L188 -180Q208 -165 229 -143Q250 -120 269 -91Q288 -62 302 -28L326 38L343 44L415 301L478 500H558L358 -28Q334 -92 304 -138Q274 -184 233 -209Q193 -234 136 -234ZM285 -97 37 500H235L357 105L385 95ZM9 444V500H326V443L232 428H105ZM388 444V500H591V444L499 429H477Z"],"z":[0.507,"M23 0V52L301 461L298 435L294 452L213 443H117L151 482L114 336L31 338L39 500H476V448L201 39L206 66L209 48L295 57H399L365 19L403 173H487L478 0Z"],"A":[0.712,"M12 0V66L116 73H136L235 66V0ZM61 0 289 658H426L658 0H468L293 543H295L275 440L135 0ZM172 185V249H490V185ZM367 0V65L485 72H572L699 65V0Z"],"B":[0.69,"M30 0V66L159 73H175V0ZM108 0Q109 51 109 101Q109 151 109 202Q109 252 109 302V355Q109 405 109 455Q109 505 109 556Q109 607 108 656H293Q293 607 293 557Q292 507 292 456Q292 405 292 355V305Q292 253 292 202Q292 151 293 101Q293 51 293 0ZM227 0V67H326Q400 67 436 98Q473 128 473 188Q473 250 438 280Q403 311 330 311H218V372H323Q364 372 390 386Q417 399 429 425Q442 450 442 485Q442 519 430 543Q418 566 393 578Q369 590 330 590H227V656H358Q448 656 507 637Q566 619 594 585Q622 551 622 504Q622 461 599 430Q576 398 529 378Q481 358 405 354V346Q493 344 549 326Q605 308 633 273Q661 239 661 187Q661 150 643 115Q626 81 588 55Q550 30 488 15Q425 0 334 0ZM30 591V656H175V583H159Z"],"C":[0.665,"M403 -17Q329 -17 262 3Q196 23 146 65Q96 107 68 171Q39 234 39 322Q39 415 69 481Q99 547 151 590Q203 633 270 654Q337 674 410 674Q478 674 530 660Q582 646 619 626L625 469H544L504 620L576 612V552Q542 580 509 594Q475 607 434 607Q379 607 333 578Q287 548 259 486Q231 425 231 329Q231 234 258 172Q284 110 330 80Q376 51 433 51Q476 51 512 64Q548 78 584 103V45L510 38L551 189H631L625 33Q587 13 533 -2Q479 -17 403 -17Z"],"D":[0.752,"M30 0V66L159 73H182V0ZM108 0Q109 50 109 100Q109 150 109 200Q109 251 109 301V357Q109 407 109 457Q109 506 109 557Q109 607 108 656H295Q295 607 294 557Q294 507 294 457Q294 407 294 357V302Q294 252 294 201Q294 151 294 100Q295 50 295 0ZM221 0V67H334Q396 67 438 96Q481 126 502 185Q524 243 524 330Q524 461 475 526Q426 590 336 590H221V656H352Q464 656 546 619Q627 582 670 510Q714 437 714 333Q714 227 668 153Q623 78 539 39Q455 0 337 0ZM30 591V656H182V583H159Z"],"E":[0.63,"M31 0V66L162 73H178V0ZM108 0Q109 50 109 100Q109 150 109 200Q109 250 109 300V357Q109 406 109 456Q109 506 109 557Q109 607 108 656H295Q295 607 295 557Q294 507 294 457Q294 407 294 357V302Q294 252 294 201Q294 151 295 100Q295 50 295 0ZM212 0V65H517L480 27L512 177H595L587 0ZM200 303V371H432V303ZM409 230 394 327V351L409 444H477V230ZM31 591V656H178V583H162ZM492 484 460 629 501 591H212V656H567L575 484Z"],"F":[0.608,"M31 0V66L162 73H250L388 66V0ZM108 0Q109 50 109 100Q109 150 109 200Q109 250 109 300V357Q109 406 109 456Q109 506 109 557Q109 607 108 656H295Q295 607 295 557Q294 507 294 457Q294 407 294 357V302Q294 252 294 201Q294 151 295 100Q295 50 295 0ZM200 301V369H433V301ZM411 223 396 319V349L411 442H478V223ZM31 591V656H178V583H162ZM495 484 463 629 504 591H212V656H571L579 484Z"],"G":[0.727,"M405 -17Q326 -17 259 4Q192 25 143 68Q93 110 66 174Q39 238 39 325Q39 411 67 476Q95 541 145 585Q195 629 264 652Q334 674 416 674Q459 674 498 668Q537 662 570 651Q603 641 628 628L633 470H553L510 622L584 616V557Q550 583 515 595Q479 607 439 607Q382 607 335 577Q288 547 259 486Q231 425 231 331Q231 236 258 173Q285 111 332 80Q378 50 436 50Q473 50 499 60Q526 70 554 87L473 14V86Q473 147 473 205Q473 264 472 325H650Q649 266 648 206Q648 145 648 85V39Q600 13 540 -2Q481 -17 405 -17ZM382 260V325H704V260L593 252H511Z"],"H":[0.802,"M30 0V66L165 73H231L365 66V0ZM107 0Q108 50 108 100Q108 150 108 200Q108 250 108 300V357Q108 407 108 456Q108 506 108 557Q108 607 107 656H294Q294 605 293 554Q293 503 293 452Q293 401 293 349V312Q293 260 293 207Q293 155 293 104Q294 52 294 0ZM206 301V369H597V301ZM437 0V66L570 73H636L771 66V0ZM509 0Q510 52 510 103Q510 154 510 206Q510 259 510 312V349Q510 401 510 452Q510 503 510 554Q510 605 509 656H695Q694 607 694 557Q693 508 693 457Q693 407 693 357V300Q693 251 693 201Q693 151 694 101Q694 50 695 0ZM30 591V656H365V591L231 583H165ZM437 591V656H771V591L636 583H570Z"],"I":[0.403,"M30 0V66L167 73H234L372 66V0ZM108 0Q109 50 109 100Q109 150 109 200Q109 250 109 300V357Q109 406 109 456Q109 506 109 557Q109 607 108 656H295Q295 607 294 557Q294 508 294 457Q294 407 294 357V301Q294 251 294 200Q294 150 294 100Q295 50 295 0ZM30 591V656H372V591L234 583H167Z"],"J":[0.411,"M61 -148Q10 -148 -22 -131Q-53 -115 -58 -81Q-53 -48 -34 -33Q-15 -17 13 -17Q42 -17 60 -27Q78 -37 101 -64L136 -98L119 -99H141L133 -100Q134 -72 133 -46Q132 -19 131 11Q129 41 129 77Q128 113 128 159Q128 189 128 220Q128 251 128 285Q128 319 128 357Q127 396 127 441Q127 486 127 539Q126 592 125 656H309Q308 582 307 509Q307 437 307 361V194Q307 136 302 96Q298 55 289 26Q279 -3 266 -25Q253 -47 238 -66Q202 -108 159 -128Q115 -148 61 -148ZM35 591V656H386V591L248 583H176Z"],"K":[0.748,"M108 0Q109 50 109 100Q109 150 109 200Q109 250 109 300V357Q109 407 109 457Q109 506 109 557Q109 607 108 656H290Q290 607 290 557Q289 507 289 457Q289 407 289 357V296Q289 249 289 199Q289 150 290 100Q290 50 290 0ZM30 0V66L167 73H234L355 66V0ZM30 591V656H366V591L234 583H167ZM418 0V66L533 73H607L735 66V0ZM448 591V656H704V591L589 583L545 582ZM224 170 222 263H257L334 361L585 656H679ZM508 0 334 328 450 458 713 0Z"],"L":[0.614,"M31 0V66L162 73H178V0ZM108 0Q109 50 109 99Q109 149 109 197Q109 244 109 289V357Q109 407 109 457Q109 507 109 557Q109 606 108 656H295Q295 607 295 557Q294 507 294 457Q294 407 294 357V292Q294 246 294 198Q294 149 295 100Q295 50 295 0ZM212 0V66H508L469 28L506 206H586L577 0ZM31 591V656H385V591L244 583H162Z"],"M":[0.924,"M24 0V66L131 73H168L268 66V0ZM37 591V656H161L161 583H145ZM113 0V656H170L186 302V0ZM364 0 165 578H136V656H316L470 199H460L494 322L607 656H685V579H646L611 456L455 0ZM559 0V66L671 73H766L895 66V0ZM634 0Q635 51 635 101Q635 151 635 200Q635 249 635 293L637 656H817Q817 607 816 557Q816 507 816 457Q816 407 816 357V300Q816 251 816 200Q816 150 816 100Q817 50 817 0ZM749 583V656H892V591L766 583Z"],"N":[0.744,"M29 0V66L131 73H170L291 66V0ZM112 0V624H172L185 299V0ZM455 591V656H718V591L618 583H580ZM517 -1 174 530H149L122 587L37 591V656H286L574 210L573 207L563 393V656H634V-1Z"],"O":[0.748,"M374 -17Q309 -17 248 5Q188 26 140 68Q93 111 66 175Q39 240 39 328Q39 414 67 479Q94 544 141 587Q188 631 248 652Q309 674 374 674Q440 674 500 653Q561 631 607 589Q654 546 681 481Q709 417 709 330Q709 243 682 178Q655 114 607 70Q560 26 500 5Q440 -17 374 -17ZM374 51Q412 51 439 71Q466 91 483 128Q501 165 509 216Q517 267 517 328Q517 390 509 440Q501 491 483 529Q466 566 439 587Q412 607 374 607Q337 607 310 587Q282 566 265 529Q247 492 239 442Q231 391 231 330Q231 268 239 217Q247 166 265 129Q282 91 310 71Q337 51 374 51Z"],"P":[0.659,"M30 0V66L167 73H243L387 66V0ZM108 0Q109 50 109 100Q109 150 109 200Q109 250 109 300V357Q109 407 109 456Q109 506 109 557Q109 607 108 656H295Q295 607 294 557Q294 507 294 457Q294 407 294 357V286Q294 243 294 196Q294 149 294 100Q295 50 295 0ZM219 247V311H318Q365 311 395 329Q425 346 439 379Q453 411 453 456Q453 525 421 558Q388 590 321 590H227V656H325Q433 656 501 633Q569 609 601 565Q633 520 633 458Q633 396 602 349Q571 301 503 274Q435 247 325 247ZM30 591V656H175V583H159Z"],"Q":[0.748,"M507 -209Q438 -209 388 -183Q337 -157 311 -107Q285 -57 287 14L287 32H457Q452 -17 463 -53Q473 -88 499 -106Q525 -125 565 -125Q585 -125 605 -121Q624 -117 639 -112L664 -174Q641 -188 602 -199Q564 -209 507 -209ZM374 -17Q309 -17 248 5Q188 26 140 68Q93 111 66 175Q39 240 39 328Q39 414 67 479Q94 544 141 587Q188 631 248 652Q309 674 374 674Q440 674 500 653Q561 631 607 589Q654 546 681 481Q709 417 709 330Q709 243 682 178Q655 114 607 70Q560 26 500 5Q440 -17 374 -17ZM374 51Q412 51 439 71Q466 91 483 128Q501 165 509 216Q517 267 517 328Q517 390 509 440Q501 491 483 529Q466 566 439 587Q412 607 374 607Q337 607 310 587Q282 566 265 529Q247 492 239 442Q231 391 231 330Q231 268 239 217Q247 166 265 129Q282 91 310 71Q337 51 374 51Z"],"R":[0.733,"M30 0V66L167 73H235L369 66V0ZM108 0Q109 51 109 101Q109 151 109 201Q109 251 109 300V357Q109 406 109 455Q109 505 109 556Q109 607 108 656H293Q293 606 293 555Q292 504 292 453Q292 401 292 346V310Q292 257 292 205Q292 153 293 102Q293 51 293 0ZM604 -13Q534 -13 494 14Q455 40 446 102L429 208Q424 241 413 261Q402 281 384 290Q366 298 337 298H204V361H334Q379 361 407 376Q435 390 447 416Q459 443 459 477Q459 535 428 563Q397 590 337 590H227V656H367Q501 656 571 614Q641 572 641 495Q641 452 615 419Q590 386 536 366Q483 346 400 344V337Q459 337 498 329Q536 321 560 303Q584 285 598 255Q611 225 619 180L648 20L557 80L720 64V0Q701 -3 684 -6Q667 -9 648 -11Q629 -13 604 -13ZM30 591V656H175V583H159Z"],"S":[0.582,"M268 -17Q205 -17 145 -4Q84 9 42 30L45 187H135L165 31L93 43V97Q120 82 146 72Q172 61 201 56Q229 50 264 50Q306 50 331 61Q357 73 370 94Q382 114 382 139Q382 164 372 182Q362 199 341 212Q320 226 285 239L253 254Q192 279 146 309Q100 339 76 378Q51 418 51 476Q51 541 84 584Q117 628 176 651Q234 674 309 674Q373 674 425 661Q476 647 509 630L504 480H418L389 628L464 613V560Q429 582 395 596Q362 609 317 609Q285 609 262 599Q239 588 227 569Q214 550 214 526Q214 501 225 484Q235 467 257 452Q279 438 313 423L348 409Q412 382 456 353Q501 324 524 285Q548 246 548 190Q548 127 514 80Q480 34 418 9Q355 -17 268 -17Z"],"T":[0.675,"M156 0V66L298 73H373L521 66V0ZM244 0Q245 50 246 100Q246 150 246 200Q246 250 246 300V357Q246 406 246 456Q246 506 246 557Q245 607 244 656H431Q431 607 431 557Q430 507 430 457Q430 407 430 357V301Q430 251 430 200Q430 150 431 100Q431 50 431 0ZM25 463 29 656H647L650 463H568L537 642L598 591H78L140 642L108 463Z"],"U":[0.757,"M376 -17Q296 -17 235 10Q174 37 139 95Q104 154 104 248V362Q104 411 104 460Q104 509 104 558Q104 608 103 656H290Q289 608 288 559Q288 510 288 461Q288 412 288 362V268Q288 197 304 154Q321 111 353 91Q386 71 432 71Q478 71 510 91Q542 111 560 155Q578 198 578 269V656H651V268Q651 172 619 108Q587 45 526 14Q465 -17 376 -17ZM29 591V656H374V591L233 583H163ZM488 591V656H733V591L627 587H600Z"],"V":[0.702,"M289 0 49 656H244L414 126H412L448 278L573 656H650L421 0ZM12 591V656H352V593L213 583H140ZM469 593V656H696V591L601 583H574Z"],"W":[1.04,"M244 0 52 656H247L369 129H368L393 258L511 656H636L772 126H772L802 275L906 656H983L782 0H646L517 498H518L496 381L381 0ZM12 591V656H340V591L217 583H130ZM420 591V656H740V591L631 583H536ZM814 591V656H1033V591L940 583H914Z"],"X":[0.687,"M9 0V66L116 70H140L238 66V0ZM36 0 277 351 337 309H301L265 228L124 0ZM332 0V66L461 73H543L678 66V0ZM394 322 338 377H379L413 456L533 656H620ZM449 0 39 656H240L649 0ZM13 591V656H347V591L220 583H134ZM422 591V656H647V591L546 588H516Z"],"Y":[0.667,"M155 0V66L297 73H371L515 66V0ZM241 0Q242 37 242 72Q242 106 243 143Q243 180 243 221Q243 262 243 310H427Q427 262 427 221Q427 181 427 144Q427 107 428 72Q428 38 428 0ZM261 211 36 656H246L403 305H392L428 402L545 656H628L402 211ZM11 591V656H357V591L232 583H142ZM437 591V656H660V591L565 583H538Z"],"Z":[0.601,"M24 0V54L381 617L368 569V601L244 592H108L154 628L116 463H35L42 656H568V603L211 39L224 87V56L351 64H507L461 28L498 194H580L574 0Z"],"°":[0.344,"M172 448Q208 448 231 471Q254 494 254 534Q254 575 231 599Q208 623 172 623Q137 623 114 599Q91 575 91 534Q91 494 114 471Q137 448 172 448ZM172 397Q134 397 103 413Q71 430 52 460Q33 491 33 534Q33 577 52 609Q71 641 103 657Q134 674 172 674Q211 674 242 657Q274 640 293 609Q312 577 312 534Q312 491 293 460Q274 430 242 413Q211 397 172 397Z"],"²":[0.402,"M45 418V483L134 564Q170 596 191 621Q213 647 222 672Q231 696 231 722Q231 760 212 778Q193 796 159 796Q140 796 126 794Q112 792 98 787L155 816L145 748Q141 717 126 703Q111 689 88 689Q72 689 59 699Q46 708 41 723Q45 779 90 807Q134 835 201 835Q275 835 313 802Q351 769 351 722Q351 690 335 660Q318 630 283 603Q248 575 192 548L101 503L120 529V511H358V418Z"],"³":[0.402,"M187 407Q118 407 80 434Q43 461 36 512Q42 531 54 541Q66 550 82 550Q103 550 118 538Q133 526 135 494L142 424L106 453Q117 451 128 448Q140 446 154 446Q200 446 222 468Q243 489 243 530Q243 567 222 587Q202 607 159 607H135V649H156Q196 649 216 667Q236 685 236 725Q236 763 219 780Q202 796 168 796Q154 796 143 794Q131 792 119 789L162 816L154 753Q150 728 135 718Q121 707 101 707Q83 707 73 714Q62 721 57 734Q59 767 77 789Q95 812 126 824Q157 835 197 835Q277 835 315 806Q353 776 353 733Q353 693 319 665Q285 636 216 633L216 629Q295 627 330 601Q365 575 365 524Q365 490 345 464Q326 437 286 422Q246 407 187 407Z"]}`),Lora:JSON.parse(`{"0":[0.636,"M318 -16Q242 -16 189 16Q136 49 104 102Q72 156 58 220Q43 284 43 347Q43 410 60 475Q78 540 113 594Q148 649 200 682Q252 716 322 716Q395 716 446 683Q498 650 530 596Q562 543 577 479Q592 415 592 352Q592 290 576 225Q559 160 525 106Q491 51 440 18Q388 -16 318 -16ZM324 55Q359 55 382 77Q405 99 418 138Q430 176 435 226Q440 276 440 331Q440 392 436 448Q431 505 418 550Q406 594 382 620Q359 646 320 646Q284 646 260 624Q236 602 222 563Q207 524 201 474Q195 424 195 368Q195 326 198 282Q200 238 208 198Q215 157 229 125Q243 93 266 74Q290 55 324 55Z"],"1":[0.406,"M80 0V66Q103 67 118 72Q134 77 142 95Q151 113 151 153V554L42 489L6 549L235 716H295V164Q295 137 294 112Q294 87 292 74Q308 76 332 76Q357 77 367 77V0Z"],"2":[0.533,"M39 0Q39 52 52 93Q66 134 88 167Q111 200 138 228Q166 256 195 283Q268 351 298 406Q329 461 329 515Q329 547 321 577Q313 607 292 626Q271 646 233 645Q206 645 184 632Q163 620 152 603Q163 592 168 577Q172 562 172 551Q172 540 165 524Q158 509 144 498Q129 487 104 487Q73 489 56 510Q40 531 40 560Q40 583 54 610Q68 636 96 660Q124 685 164 700Q205 716 258 716Q298 716 338 706Q377 696 410 674Q443 652 462 616Q482 580 482 527Q482 502 473 474Q464 447 440 414Q416 382 373 340Q330 298 262 242Q207 197 181 160Q155 123 150 103L346 98Q369 97 386 102Q402 106 412 120Q421 135 421 163H485L477 0Z"],"3":[0.56,"M252 -16Q177 -16 129 6Q81 29 58 63Q35 97 35 131Q35 161 54 184Q72 206 103 207Q128 208 142 197Q156 186 162 171Q168 156 168 143Q168 133 164 120Q160 108 152 97Q163 78 188 68Q214 57 242 57Q305 57 337 95Q369 133 369 189Q369 223 356 257Q343 291 311 314Q279 336 221 335Q214 335 196 334Q178 333 169 332V404Q177 403 184 403Q191 403 198 403Q242 403 273 419Q304 435 320 463Q337 491 338 528Q339 563 330 590Q320 616 300 631Q279 646 245 646Q218 646 196 633Q174 620 166 604Q175 593 178 578Q182 564 182 555Q182 543 176 528Q169 512 154 501Q139 490 114 491Q83 492 67 513Q51 534 51 563Q51 593 74 629Q97 665 144 690Q191 716 261 716Q323 716 374 699Q424 682 454 643Q483 604 483 539Q483 513 468 480Q454 448 421 421Q388 394 333 381Q429 364 474 312Q520 260 520 196Q520 128 486 80Q451 33 390 8Q330 -16 252 -16Z"],"4":[0.547,"M416 164Q416 137 415 112Q414 87 412 74Q429 76 453 76Q477 77 487 77V0H202V66H208Q231 66 248 71Q264 76 274 94Q283 113 283 153V181H12V275L355 716H416V271H514V181H416ZM282 506 105 274 283 273 284 506Z"],"5":[0.54,"M250 -16Q185 -16 139 5Q93 26 68 58Q44 89 44 121Q44 150 62 173Q80 196 111 197Q136 198 150 188Q164 177 170 162Q176 147 176 133Q176 125 174 114Q171 102 165 92Q170 81 183 72Q196 64 212 60Q229 55 243 55Q283 55 308 76Q332 97 343 130Q354 163 354 197Q354 220 351 249Q348 278 336 306Q325 334 300 352Q276 370 234 370Q220 370 201 366Q182 363 160 355Q137 347 114 333L71 366L67 700H326Q361 700 382 712Q402 723 402 765H465L458 603L144 597V419Q167 429 201 436Q235 443 265 443Q327 443 373 425Q419 407 449 376Q479 344 494 304Q508 263 508 218Q508 141 470 88Q433 36 374 10Q315 -16 250 -16Z"],"6":[0.575,"M287 -16Q198 -16 145 26Q92 67 69 143Q46 219 46 322Q46 357 53 407Q60 457 77 510Q94 564 125 611Q156 658 204 687Q252 716 320 716Q383 716 424 695Q464 674 483 644Q502 613 502 582Q502 555 486 533Q470 511 439 511Q402 511 388 532Q373 554 373 574Q373 582 376 595Q379 608 387 618Q379 630 362 639Q344 648 319 646Q290 644 268 628Q247 611 232 584Q218 558 210 525Q201 492 196 457Q192 422 191 390Q202 403 222 416Q243 428 269 436Q295 445 319 446Q375 448 415 432Q455 415 481 384Q507 352 520 309Q532 266 532 215Q532 152 500 100Q469 47 414 16Q358 -16 287 -16ZM292 54Q327 54 346 74Q366 93 374 124Q381 156 381 190Q381 213 378 242Q376 272 367 300Q358 329 340 348Q322 366 291 366Q270 366 250 357Q231 348 216 333Q200 318 191 300Q191 265 196 223Q201 181 212 142Q224 104 244 79Q263 54 292 54Z"],"7":[0.469,"M200 -16Q169 -16 156 2Q144 20 144 42Q144 62 154 93Q163 124 178 162Q193 199 209 236Q226 276 248 328Q270 380 299 447Q328 514 364 599L154 601Q120 602 99 586Q78 571 78 530H15L22 700H448V609Q414 540 390 475Q365 410 346 345Q326 280 308 210Q291 140 271 60Q264 32 246 8Q229 -17 200 -16Z"],"8":[0.572,"M283 -16Q247 -16 208 -7Q168 2 134 22Q99 42 78 76Q56 109 56 158Q56 196 76 231Q95 266 125 296Q155 325 188 344Q122 385 94 435Q67 485 67 525Q67 574 88 610Q108 646 142 670Q176 693 216 704Q255 716 294 716Q346 716 393 696Q440 677 470 639Q500 601 500 546Q500 512 482 481Q464 450 436 425Q409 400 381 382Q432 351 465 317Q498 283 514 246Q530 210 530 172Q530 107 496 66Q461 24 404 4Q348 -16 283 -16ZM284 54Q332 53 360 82Q387 110 387 151Q387 189 359 230Q331 270 257 307Q217 276 198 236Q180 197 178 168Q176 121 206 88Q236 55 284 54ZM316 423Q348 447 370 480Q391 514 392 542Q394 592 367 619Q340 646 302 646Q273 646 252 634Q230 621 218 600Q207 579 207 553Q207 514 240 478Q272 441 316 423Z"],"9":[0.576,"M255 -16Q189 -16 149 3Q109 22 90 52Q72 82 72 115Q72 142 90 166Q107 189 138 189Q176 189 189 168Q202 146 202 126Q202 118 198 104Q195 91 188 83Q196 71 214 62Q231 54 256 55Q285 57 307 72Q329 86 344 111Q360 136 370 168Q379 200 382 236Q386 273 384 311Q368 292 332 274Q296 256 258 254Q203 253 162 270Q122 286 96 318Q69 350 56 393Q43 436 43 487Q43 554 74 606Q104 657 158 686Q213 716 284 716Q351 716 398 691Q444 666 473 620Q502 575 516 513Q529 451 529 378Q529 333 522 280Q516 227 500 175Q483 123 452 80Q422 36 374 10Q325 -16 255 -16ZM286 334Q307 334 326 343Q345 352 360 367Q375 382 384 400Q384 448 379 492Q374 536 362 571Q351 606 332 626Q312 646 283 646Q253 646 233 626Q213 607 204 576Q194 545 194 510Q194 488 197 458Q200 428 209 400Q218 371 236 352Q255 334 286 334Z"],".":[0.233,"M118 -16Q85 -16 64 7Q44 30 44 62Q44 94 66 117Q88 140 117 140Q148 140 168 117Q189 94 189 62Q189 30 170 7Q150 -16 118 -16Z"],",":[0.25,"M116 -187 77 -159Q88 -145 102 -119Q115 -93 125 -62Q135 -30 134 -1Q127 -3 122 -4Q118 -4 113 -4Q86 -4 65 12Q44 28 44 62Q44 92 64 114Q83 137 116 137Q162 138 185 108Q208 77 208 32Q208 0 198 -36Q188 -72 168 -110Q147 -148 116 -187Z"],"%":[0.904,"M193 -17 128 44 698 716 771 650ZM230 325Q169 325 126 352Q84 380 62 424Q41 468 41 517Q41 564 63 609Q85 654 127 684Q169 715 228 716Q290 717 332 688Q374 660 396 616Q417 572 417 526Q417 473 392 427Q367 381 325 353Q283 325 230 325ZM231 405Q256 405 270 422Q283 438 289 463Q295 488 295 511Q295 531 292 553Q289 575 282 594Q274 614 261 626Q248 639 229 639Q204 639 190 620Q175 601 170 576Q164 551 164 532Q164 513 167 491Q170 469 177 450Q184 430 197 418Q210 405 231 405ZM677 -16Q616 -16 574 12Q531 39 510 83Q488 127 488 176Q488 223 510 268Q532 313 574 344Q616 374 675 375Q736 376 778 348Q820 319 842 275Q864 231 864 185Q864 133 839 87Q814 41 772 12Q730 -16 677 -16ZM678 64Q703 64 716 81Q730 98 736 122Q742 147 742 170Q742 190 739 212Q736 234 728 254Q721 273 708 286Q695 298 676 298Q651 298 636 279Q622 260 616 235Q610 210 610 191Q610 172 613 150Q616 128 624 108Q631 89 644 76Q657 64 678 64Z"],"+":[0.53,"M42 399H488V321H42ZM304 583V137H226V583Z"],"-":[0.471,"M51 260V368H419V263Z"],"−":[0.53,"M42 399H488V321H42Z"],"×":[0.53,"M135 545 450 230 395 175 80 490ZM450 491 134 175 80 229 396 545Z"],"€":[0.809,"M470 -16Q387 -16 321 16Q255 48 210 104Q166 160 146 232L42 231L60 310L133 309Q132 324 132 339Q132 354 132 368H42L60 446H145Q163 518 205 580Q247 641 315 678Q383 716 477 716Q516 716 560 704Q604 693 644 667L646 709H723L699 490H633Q633 539 616 573Q600 607 568 626Q537 644 490 644Q435 644 394 617Q352 590 325 545Q298 500 286 446L621 445L574 370L276 369Q275 354 275 339Q275 324 278 309L561 308L511 233L291 232Q313 150 366 108Q418 65 494 65Q557 65 619 98Q681 130 723 188L771 144Q722 77 668 42Q614 8 562 -4Q511 -16 470 -16Z"],"$":[0.588,"M263 -154 262 -13Q231 -8 198 4Q165 15 136 33L138 -9H61V225H126Q140 141 186 98Q232 56 302 56Q355 56 384 84Q413 113 413 156Q413 190 392 211Q372 232 338 248Q305 263 267 278Q209 302 160 334Q110 367 80 414Q50 460 50 525Q50 555 59 587Q68 619 90 647Q112 675 151 694Q190 713 250 716V837H344L343 706Q365 700 386 691Q406 682 424 668L421 709H499V476H433Q424 532 404 570Q385 607 353 626Q321 645 274 644Q246 644 225 633Q204 622 192 602Q180 583 180 558Q180 527 194 506Q208 484 242 464Q275 444 332 418Q369 402 407 382Q445 361 476 334Q508 307 527 271Q546 235 546 186Q546 134 524 92Q502 50 460 23Q417 -4 355 -13L354 -154Z"],"£":[0.573,"M121 375Q116 397 112 422Q109 446 109 475Q109 552 138 606Q168 660 216 688Q264 716 319 716Q381 716 418 696Q455 675 472 646Q488 618 488 592Q488 563 472 541Q455 519 424 518Q400 517 385 528Q370 538 363 552Q356 567 356 579Q356 592 360 606Q363 619 373 631Q369 637 358 642Q347 646 330 646Q294 646 274 625Q253 604 244 574Q236 543 236 512Q236 473 240 439Q245 405 250 375H408V298L266 295Q272 266 267 236Q262 206 246 180Q230 154 201 134Q225 143 244 146Q264 149 281 149Q318 149 344 136Q371 124 392 112Q412 99 431 99Q442 99 453 113Q464 127 466 156H531Q528 83 500 34Q471 -16 415 -16Q399 -16 384 -12Q368 -8 354 -1Q339 6 325 14Q311 23 297 32Q274 46 245 58Q216 71 190 72Q181 35 158 10Q134 -16 107 -16Q76 -16 64 1Q51 18 51 40Q51 69 76 94Q101 120 138 133Q145 146 150 167Q155 188 155 204Q155 229 152 251Q148 273 143 293L64 292V375Z"],"¥":[0.722,"M231 0V66Q252 67 268 71Q283 75 292 90Q301 105 302 138H193V215H303V265H193V342H242L118 531Q103 554 92 582Q80 610 80 626Q64 625 54 624Q43 624 32 623V700H326V634Q297 636 278 628Q259 620 255 602Q251 584 267 557L344 432Q349 425 358 408Q368 390 378 370Q389 351 394 336Q409 366 414 377Q419 388 420 389Q420 390 420 390Q420 390 424 398Q429 407 442 433L494 535Q499 546 508 564Q518 581 528 598Q539 616 547 627Q531 626 506 625Q481 624 470 623V700H691V634Q657 629 632 606Q607 582 578 527L479 340H547V267L447 266V214L547 213V140L447 139Q447 126 446 114Q445 101 444 91Q444 81 443 74Q460 76 486 76Q513 77 523 77V0Z"],"/":[0.699,"M103 -271 25 -220 583 755 674 697Z"],":":[0.25,"M124 -16Q92 -16 72 7Q51 30 51 62Q51 94 73 117Q95 140 124 140Q155 140 175 117Q196 94 196 62Q196 30 176 7Q157 -16 124 -16ZM124 387Q92 387 72 410Q51 433 51 465Q51 497 73 520Q95 543 124 543Q155 543 175 520Q196 497 196 465Q196 433 176 410Q157 387 124 387Z"]," ":[0.263,""],"a":[0.524,"M319 0Q317 14 316 24Q316 33 315 46Q281 12 243 -2Q205 -16 166 -16Q102 -16 66 22Q30 60 30 117Q30 165 54 199Q79 233 120 254Q160 276 210 288Q259 299 309 301V353Q309 379 302 400Q296 421 280 433Q265 445 237 444Q218 443 200 436Q182 429 169 416Q177 407 179 396Q181 386 181 378Q181 358 165 336Q149 315 114 316Q84 317 68 337Q52 357 52 384Q52 424 80 454Q109 483 157 500Q205 516 263 516Q351 516 400 470Q448 425 448 325Q448 291 448 267Q448 243 448 219Q447 195 447 161Q447 147 446 122Q445 96 443 73Q460 75 479 76Q498 76 508 76V0ZM308 230Q280 227 255 220Q230 213 212 201Q193 189 182 172Q172 155 172 134Q173 106 190 94Q207 82 229 82Q252 82 272 92Q292 102 308 118Q308 128 308 138Q308 147 308 157Q308 175 308 194Q308 212 308 230Z"],"b":[0.573,"M63 565Q63 583 64 606Q64 630 66 652Q50 651 28 650Q7 650 -4 649V725Q43 725 74 730Q106 735 124 742Q143 749 150 755H204V462Q238 492 273 504Q308 516 339 516Q399 516 444 485Q490 454 516 397Q541 340 541 263Q541 183 512 120Q482 56 428 20Q374 -16 298 -16Q271 -16 230 -4Q188 7 153 44L123 0H63ZM204 150Q204 116 215 96Q226 76 243 67Q260 58 277 57Q322 56 348 83Q373 110 384 154Q394 199 394 248Q394 294 383 335Q372 376 348 402Q324 427 285 426Q260 425 239 414Q218 402 204 383Z"],"c":[0.518,"M277 -16Q210 -16 154 14Q98 44 64 101Q31 158 31 239Q31 296 50 346Q69 396 104 434Q138 472 186 494Q233 516 291 516Q355 516 398 496Q440 477 462 446Q483 414 483 379Q483 350 466 328Q448 305 416 304Q378 303 363 326Q348 348 348 369Q348 378 351 390Q354 403 360 413Q353 428 339 435Q325 442 310 444Q296 447 287 446Q239 443 208 398Q177 353 177 268Q177 218 190 174Q202 131 231 103Q260 75 309 73Q351 72 391 93Q431 114 459 150L505 105Q469 55 430 29Q391 3 352 -6Q314 -16 277 -16Z"],"d":[0.596,"M234 -16Q174 -16 128 15Q83 46 58 103Q32 160 32 237Q32 318 63 381Q94 444 150 480Q206 516 280 516Q307 516 328 510Q350 505 369 498V564Q369 578 370 604Q371 630 373 652Q357 651 335 650Q313 649 302 649V725Q349 725 380 730Q412 735 430 742Q449 749 456 755H510V161Q510 147 509 122Q508 96 506 73Q523 75 542 76Q561 76 571 76V0H381Q380 11 378 23Q377 35 375 46Q342 12 307 -2Q272 -16 234 -16ZM286 75Q312 75 334 88Q356 102 369 123Q369 138 369 153Q369 168 369 183V423Q359 431 339 436Q319 442 298 442Q252 441 226 413Q200 385 190 342Q179 299 179 252Q179 210 190 169Q200 128 224 102Q247 75 286 75Z"],"e":[0.538,"M278 -16Q205 -16 149 16Q93 49 62 108Q31 168 31 249Q31 319 62 380Q93 441 150 478Q206 516 281 516Q323 516 363 504Q403 493 436 465Q468 437 488 389Q507 341 506 269L178 263Q178 209 192 166Q205 123 236 98Q267 73 319 73Q339 73 364 80Q390 87 416 104Q443 120 466 148L511 106Q475 55 434 28Q393 2 352 -7Q312 -16 278 -16ZM184 333H368Q367 375 356 400Q346 424 328 435Q310 446 286 446Q242 446 217 414Q192 383 184 333Z"],"f":[0.369,"M103 529Q103 650 156 702Q209 755 299 755Q346 755 374 742Q402 728 414 708Q426 688 426 667Q426 641 410 621Q394 601 364 600Q335 599 319 616Q303 632 303 657Q303 662 304 667Q304 672 305 677Q300 682 294 684Q287 685 282 685Q266 685 257 676Q248 666 245 652Q242 638 242 623V500H354V423L243 420L244 163Q244 149 243 122Q242 96 240 73Q257 75 278 76Q300 76 310 76V0H43V65Q71 65 84 76Q96 87 100 108Q103 128 103 154V418L30 417V500H103Z"],"g":[0.557,"M256 -271Q170 -271 120 -252Q70 -234 49 -204Q28 -174 28 -140Q28 -119 37 -98Q46 -77 66 -58Q87 -38 123 -25Q82 -14 66 10Q49 35 49 63Q49 89 70 122Q91 154 146 171Q104 188 77 224Q50 260 48 311Q46 371 78 418Q110 464 162 490Q214 516 271 516Q297 516 331 509Q365 502 390 485Q401 516 418 544Q436 571 461 588Q486 606 517 606Q551 606 568 588Q586 571 586 542Q586 530 580 516Q575 501 562 491Q548 481 524 481Q509 481 494 492Q479 504 476 520Q463 516 450 494Q437 472 435 455Q464 430 479 397Q494 364 494 326Q494 268 462 224Q429 179 378 154Q326 128 267 128Q254 128 238 130Q222 131 207 131Q185 131 170 123Q155 115 155 101Q155 82 184 75Q213 68 283 64Q360 60 418 44Q475 29 507 -4Q539 -37 539 -95Q539 -138 514 -170Q489 -203 448 -226Q406 -248 356 -260Q306 -271 256 -271ZM285 -202Q356 -202 392 -176Q429 -150 429 -122Q429 -101 413 -88Q397 -74 366 -66Q334 -58 285 -56Q263 -54 234 -53Q205 -52 183 -48Q168 -60 160 -78Q152 -96 151 -113Q149 -153 186 -178Q222 -202 285 -202ZM271 195Q298 195 316 212Q335 229 344 255Q354 281 354 308Q354 343 345 376Q336 408 318 428Q299 449 270 449Q230 449 208 413Q186 377 186 331Q186 296 196 264Q206 233 225 214Q244 195 271 195Z"],"h":[0.621,"M339 65Q367 65 380 76Q392 87 396 108Q399 128 399 154L398 296Q397 361 378 392Q359 424 317 424Q292 424 268 413Q243 402 226 387V161Q226 147 225 122Q224 96 222 73Q239 75 258 76Q277 76 287 76V0H25V65Q53 65 66 76Q78 87 81 108Q84 128 84 154V565Q84 583 85 606Q86 630 88 652Q72 651 50 650Q29 650 18 649V725Q65 725 96 730Q128 735 146 742Q165 749 172 755H226V460Q246 476 272 488Q298 501 325 508Q352 516 372 516Q464 516 502 464Q541 411 541 295V161Q541 147 540 122Q539 96 537 73Q553 75 572 76Q591 76 602 76V0H339Z"],"i":[0.327,"M41 65Q69 65 81 76Q93 87 96 108Q100 128 100 154V320Q100 338 101 362Q102 385 104 407Q88 406 66 406Q45 405 34 404V480Q80 480 112 485Q144 490 162 497Q181 504 188 510H242V161Q242 147 241 122Q240 96 238 73Q254 75 274 76Q293 76 303 76V0H41ZM166 589Q132 589 110 613Q88 637 88 671Q88 705 111 729Q134 753 165 753Q197 753 218 729Q240 705 240 671Q240 637 220 613Q200 589 166 589Z"],"j":[0.302,"M21 -271Q-35 -271 -62 -246Q-88 -220 -88 -189Q-88 -163 -72 -142Q-55 -122 -25 -121Q2 -120 19 -137Q36 -154 36 -180Q36 -184 36 -188Q35 -192 34 -197Q40 -201 51 -201Q70 -201 78 -188Q87 -176 90 -158Q93 -140 93 -126L90 320Q90 338 91 362Q92 385 94 407Q78 406 56 406Q35 405 24 404V480Q71 480 102 485Q134 490 152 497Q171 504 178 510H232V2Q232 -90 204 -151Q177 -212 129 -242Q81 -271 21 -271ZM161 589Q127 589 105 613Q83 637 83 671Q83 705 106 729Q129 753 160 753Q192 753 213 729Q235 705 235 671Q235 637 215 613Q195 589 161 589Z"],"k":[0.594,"M25 0V65Q53 65 66 76Q78 87 82 108Q85 128 85 154V565Q85 583 86 606Q87 630 89 652Q73 651 52 650Q30 650 19 649V725Q65 725 96 730Q128 735 147 742Q166 749 172 755H227V299H275L347 382Q360 396 368 406Q377 416 386 424H333V500H558V436Q523 432 496 420Q469 407 450 390Q430 373 416 357L352 285Q367 278 382 264Q396 251 417 223L484 135Q490 128 500 116Q509 104 521 92Q533 81 547 73Q561 65 576 65V0H461Q429 0 405 22Q381 45 350 87Q332 111 312 138Q293 166 276 190Q260 215 250 229L227 228V161Q227 147 226 122Q225 96 223 73Q239 75 258 76Q277 76 288 76V0Z"],"l":[0.312,"M25 65Q53 65 66 76Q78 87 81 108Q84 128 84 154V565Q84 583 85 606Q86 630 88 652Q72 651 50 650Q29 650 18 649V725Q65 725 96 730Q128 735 146 742Q165 749 172 755H226V161Q226 147 225 122Q224 96 222 73Q239 75 258 76Q277 76 287 76V0H25Z"],"m":[0.92,"M41 0V65Q69 65 81 76Q93 87 96 108Q100 128 100 154V322Q100 340 101 362Q102 385 104 407Q88 406 66 406Q45 405 34 404V480Q80 480 112 485Q144 490 162 497Q181 504 188 510H237Q239 500 240 485Q240 470 241 460Q275 486 314 501Q354 516 389 516Q435 516 465 500Q495 483 513 450Q549 480 592 498Q636 516 676 516Q757 516 798 470Q840 423 840 308V161Q840 147 839 122Q838 96 836 73Q852 75 872 76Q891 76 901 76V0H648V65Q671 65 682 76Q692 87 695 108Q698 128 698 154V307Q697 372 676 397Q656 422 622 423Q596 424 574 414Q551 404 533 390Q538 370 540 346Q542 322 542 295Q542 261 542 228Q542 195 542 161Q542 147 541 122Q540 96 538 73Q554 75 573 76Q592 76 603 76V0H345V65Q371 65 382 76Q394 87 397 108Q400 128 400 154L399 310Q399 375 380 399Q361 423 327 424Q302 424 280 413Q259 402 242 387Q242 374 242 362Q242 350 242 337V161Q242 147 241 122Q240 96 238 73Q254 75 271 76Q288 76 298 76V0Z"],"n":[0.638,"M41 0V65Q69 65 81 76Q93 87 96 108Q100 128 100 154V322Q100 340 101 362Q102 385 104 407Q88 406 66 406Q45 405 34 404V480Q80 480 112 485Q144 490 162 497Q181 504 188 510H237Q239 497 239 491Q239 485 240 480Q240 474 243 460Q263 476 289 488Q315 501 341 508Q367 516 387 516Q479 516 518 464Q556 411 556 295V161Q556 147 555 122Q554 96 552 73Q569 75 588 76Q607 76 617 76V0H355V65Q383 65 396 76Q408 87 412 108Q415 128 415 154L414 296Q414 361 396 392Q377 424 333 424Q308 424 284 413Q259 402 242 387Q242 373 242 358Q242 344 242 330V161Q242 147 241 122Q240 96 238 73Q254 75 274 76Q293 76 303 76V0Z"],"o":[0.566,"M286 -16Q214 -16 156 15Q98 46 64 104Q31 161 31 239Q31 322 66 384Q100 447 158 482Q215 516 283 516Q355 516 412 485Q469 454 502 396Q535 339 535 259Q535 175 503 113Q471 51 415 18Q359 -16 286 -16ZM290 55Q330 56 350 83Q371 110 379 151Q387 192 387 234Q387 271 382 309Q376 347 364 378Q352 409 332 428Q311 447 281 446Q242 445 220 418Q197 391 188 350Q178 310 178 266Q178 215 189 166Q200 117 224 86Q249 54 290 55Z"],"p":[0.601,"M31 -255V-190Q59 -190 72 -179Q84 -168 88 -148Q91 -127 91 -101V322Q91 340 92 362Q93 385 95 407Q79 406 57 406Q35 405 24 404V480Q71 480 102 485Q134 490 152 497Q171 504 178 510H227Q229 500 230 486Q231 471 232 462Q267 492 302 504Q336 516 367 516Q427 516 472 485Q518 454 544 397Q569 340 569 263Q569 183 538 120Q507 56 452 20Q396 -16 321 -16Q294 -16 272 -10Q251 -5 232 2V-94Q232 -108 232 -134Q231 -159 229 -182Q245 -180 264 -180Q283 -179 293 -179V-255ZM305 59Q351 60 376 86Q402 113 412 156Q422 199 422 248Q422 294 411 335Q400 376 376 402Q352 427 313 426Q288 425 267 414Q246 402 232 382Q232 351 232 320Q232 290 232 260Q232 230 232 200Q232 169 232 138Q232 108 232 77Q243 70 263 64Q283 58 305 59Z"],"q":[0.573,"M310 -255V-190Q338 -190 350 -179Q362 -168 366 -148Q369 -127 369 -101L370 40Q338 9 304 -4Q269 -16 234 -16Q174 -16 128 15Q83 46 58 103Q32 160 32 237Q32 318 63 381Q94 444 150 480Q207 516 282 516Q338 516 370 505Q403 494 422 494Q430 494 440 498Q451 503 457 510H511V-94Q511 -108 510 -134Q509 -159 507 -182Q523 -180 542 -180Q562 -179 572 -179V-255ZM286 74Q311 74 334 87Q356 100 369 121V355Q369 393 356 412Q344 430 326 436Q309 443 292 443Q248 443 223 414Q198 386 188 342Q178 299 179 252Q180 210 190 169Q201 128 224 101Q247 74 286 74Z"],"r":[0.48,"M41 65Q69 65 81 76Q93 87 96 108Q100 128 100 154V322Q100 340 101 362Q102 385 104 407Q88 406 66 406Q45 405 34 404V480H74Q113 480 146 490Q178 500 188 510H237Q239 500 240 472Q241 445 241 424Q268 457 292 477Q316 497 340 506Q363 516 387 516Q422 516 448 496Q474 477 474 433Q474 418 467 402Q460 385 445 374Q430 363 404 363Q384 363 363 375Q342 387 339 421Q319 421 299 404Q279 388 264 366Q248 343 242 324V161Q242 147 241 122Q240 96 238 73Q254 75 274 76Q293 76 303 76V0H41Z"],"s":[0.485,"M271 -16Q228 -16 187 -5Q146 6 123 23L125 -7H49L45 165H110Q113 135 134 110Q155 85 189 70Q223 56 265 56Q282 56 298 61Q313 66 324 78Q334 89 334 106Q334 125 320 137Q307 149 282 160Q256 171 218 185Q187 197 156 210Q124 223 98 242Q71 260 55 288Q39 315 39 355Q39 384 50 412Q61 441 84 464Q107 488 142 502Q178 516 227 516Q254 516 288 508Q323 499 347 482V511H423V334H358Q352 369 334 394Q315 419 286 432Q257 446 221 446Q196 446 176 434Q155 422 155 393Q155 370 171 356Q187 343 215 334Q243 325 277 313Q328 296 368 273Q407 250 430 218Q453 185 453 138Q453 86 427 52Q401 18 360 1Q318 -16 271 -16Z"],"t":[0.413,"M239 -16Q209 -16 181 -9Q153 -2 131 18Q109 37 96 75Q83 113 83 176L85 417H17V500Q48 501 77 521Q106 541 126 573Q147 605 154 640H228L227 500H354V423L227 420L226 174Q226 151 230 128Q235 106 248 92Q261 77 286 77Q300 77 324 87Q349 97 377 137L425 92Q398 52 369 30Q340 8 314 -2Q287 -12 267 -14Q247 -16 239 -16Z"],"u":[0.618,"M248 -16Q188 -16 152 7Q115 30 98 79Q82 128 82 205V320Q82 338 83 362Q84 385 85 407Q69 406 48 406Q26 405 15 404V480H25Q87 480 123 490Q159 500 169 510H224V204Q224 139 241 108Q258 76 295 76Q321 76 348 90Q374 105 391 124V320Q391 338 392 362Q393 385 395 407Q379 406 358 406Q336 405 325 404V480H349Q396 480 432 490Q468 501 478 510H533V161Q533 147 532 122Q531 96 529 73Q545 75 564 76Q584 76 594 76V0H404Q403 13 402 26Q400 39 398 52Q367 26 332 5Q296 -16 248 -16Z"],"v":[0.538,"M227 -3 69 344Q58 369 54 382Q49 395 48 404Q46 414 43 426L6 424V500H240V436Q219 435 212 424Q205 413 207 396Q209 378 216 358L268 230Q276 211 284 191Q292 171 300 151H301Q309 172 316 193Q324 214 331 235L374 357Q383 382 390 397Q398 412 407 428L345 424V500H535V436Q512 432 494 410Q476 389 463 362Q450 336 442 316L314 -3Z"],"w":[0.811,"M193 -3 72 344Q63 370 58 383Q54 396 52 405Q50 414 47 426L8 424V500H248V436Q217 435 212 412Q207 389 215 358L249 236Q255 214 260 190Q266 165 270 141Q275 162 280 187Q286 212 297 249L370 500H479L559 224Q565 203 572 178Q578 154 583 134Q587 154 594 178Q601 202 607 221L646 348Q654 375 660 392Q666 410 675 428L618 424V500H808V436Q788 436 773 423Q758 410 746 392Q735 373 728 356Q721 338 718 328L604 -3H498L429 210Q426 221 420 242Q413 263 406 288Q400 312 394 333Q389 305 379 269Q369 233 360 203Q351 173 347 162L292 -3Z"],"x":[0.548,"M40 0V64Q60 72 78 89Q96 106 116 129L203 229Q187 248 170 268Q154 287 138 306Q122 325 105 344Q93 359 74 384Q55 408 48 426L21 424V500H242V436Q214 435 218 418Q221 402 239 381L285 327L324 373Q336 387 348 401Q360 415 373 428L324 424V500H500V436Q480 428 462 416Q445 404 430 390Q415 375 400 356L333 274L449 139Q463 123 475 108Q487 92 497 74L531 76V0H295V64Q327 66 328 80Q330 93 312 113L252 176L205 120Q200 113 184 96Q169 79 160 72L206 76V0Z"],"y":[0.551,"M148 -271Q110 -271 84 -248Q57 -226 57 -189Q57 -162 74 -142Q92 -121 120 -120Q142 -119 158 -134Q173 -150 173 -177Q173 -180 173 -183Q173 -186 172 -190Q174 -190 177 -189Q186 -186 196 -172Q207 -159 217 -137Q228 -114 238 -86Q249 -57 257 -26L99 291Q71 347 62 376Q54 404 51 426L5 424V500H254V436Q217 432 214 408Q210 384 222 358L320 134Q330 160 346 214Q362 269 384 333Q388 346 394 364Q401 381 409 398Q417 416 426 427L369 424V500H547V436Q516 429 496 398Q475 367 459 322L334 -35Q306 -116 281 -168Q256 -221 225 -246Q194 -271 148 -271Z"],"z":[0.514,"M35 0V72L265 375Q282 397 297 414Q312 431 316 435L181 433Q158 433 144 416Q129 398 120 370Q111 342 106 307H44L58 500H463V437L240 134Q226 115 212 100Q198 85 184 73L325 69Q357 68 376 85Q394 102 404 132Q414 161 419 196H481L466 0Z"],"A":[0.668,"M4 0V69Q32 69 49 85Q66 101 78 127Q89 153 100 183L295 718H365L578 173Q584 158 594 128Q604 97 606 74Q623 76 638 76Q654 77 664 77V0H395V66Q423 66 434 78Q444 89 443 109Q442 129 432 154L412 209L195 205L179 158Q174 145 164 120Q155 94 147 77Q163 79 186 80Q208 80 218 80V0ZM220 280H387L341 405Q328 441 318 478Q308 514 303 542H302Q298 525 290 491Q282 457 265 410Z"],"B":[0.661,"M50 0V66Q73 67 88 72Q104 77 112 95Q121 113 121 153V536Q121 563 122 588Q124 613 125 626Q109 625 85 624Q61 624 50 623V700Q119 701 188 701Q258 701 327 702Q447 703 518 658Q588 612 583 520Q581 491 565 464Q549 436 518 414Q486 392 439 379V378Q539 362 586 312Q633 261 633 199Q633 134 602 90Q570 45 515 22Q460 0 390 0ZM262 71Q280 71 296 71Q312 71 328 72Q344 72 359 72Q420 75 448 111Q476 147 476 202Q476 248 457 274Q438 301 408 312Q379 323 347 323Q322 323 304 323Q286 323 266 322V159Q266 132 265 108Q264 84 262 71ZM266 393 318 394Q360 395 384 413Q409 431 420 462Q430 492 430 528Q430 568 414 590Q398 613 374 623Q350 633 324 632Q308 632 295 627Q282 622 274 604Q266 587 266 548Z"],"C":[0.688,"M566 476Q553 559 510 601Q468 643 398 644Q346 644 307 620Q268 596 242 556Q217 516 204 465Q192 414 192 360Q192 274 216 208Q241 141 288 103Q335 65 402 65Q465 65 527 98Q589 130 631 188L679 144Q630 77 576 42Q522 8 470 -4Q419 -16 378 -16Q301 -16 238 12Q175 39 130 88Q84 136 60 200Q35 265 35 340Q35 408 57 475Q79 542 122 596Q166 651 232 684Q298 716 385 716Q424 716 470 704Q517 691 558 667L554 709H631V476Z"],"D":[0.759,"M50 66Q73 67 88 72Q104 77 112 95Q121 113 121 153V536Q121 563 122 588Q124 613 125 626Q109 625 85 624Q61 624 50 623V700L341 701Q440 701 512 672Q585 642 632 592Q678 542 701 480Q724 419 724 357Q724 296 702 233Q681 170 635 118Q589 65 515 32Q441 0 336 0H50ZM266 164Q266 137 265 112Q264 87 262 74Q272 75 290 74Q307 74 326 74Q345 73 357 73Q412 73 452 95Q491 117 516 154Q542 192 554 239Q566 286 566 336Q566 438 538 503Q510 568 460 600Q409 632 339 634Q315 635 298 630Q282 624 274 606Q266 588 266 549Z"],"E":[0.624,"M390 241Q390 283 377 302Q364 321 342 326Q319 330 292 329L266 328V164Q266 137 265 113Q264 89 262 76H396Q426 76 454 90Q482 103 500 134Q518 166 518 220H583L578 0H50V66Q73 67 88 72Q104 77 112 95Q121 113 121 153V536Q121 563 122 588Q124 613 125 626Q109 625 85 624Q61 624 50 623V700H550L556 506H490Q490 561 471 589Q452 617 424 626Q396 636 369 635L333 634Q312 634 297 628Q282 623 274 604Q266 586 266 547V397H383L379 484H456V241Z"],"F":[0.571,"M50 0V66Q73 67 88 72Q104 77 112 95Q121 113 121 153V536Q121 563 122 588Q124 613 125 626Q109 625 85 624Q61 624 50 623V700H550L556 506H490Q490 561 471 589Q452 617 424 626Q396 636 369 635L333 634Q312 634 297 628Q282 623 274 604Q266 586 266 547V373H369L365 459H442V216H376Q376 258 363 277Q350 296 328 300Q305 305 278 304H266V164Q266 137 265 112Q264 87 262 74Q273 75 291 76Q309 76 326 76Q344 77 351 77V0Z"],"G":[0.754,"M376 -16Q268 -16 192 32Q116 79 76 160Q36 241 36 340Q36 408 58 475Q79 542 122 596Q165 651 230 684Q296 716 383 716Q410 716 444 710Q478 705 512 694Q547 683 574 667L570 709H647V476H582Q573 532 547 569Q521 606 482 625Q443 644 396 644Q344 644 306 620Q267 596 242 556Q217 516 204 465Q192 414 192 360Q192 274 216 207Q240 140 286 102Q333 63 401 63Q420 63 446 66Q472 69 498 75Q524 81 542 90V183Q542 210 544 235Q545 260 546 273Q530 272 506 272Q482 271 471 270V347H737V281Q720 280 708 277Q695 274 686 266Q678 257 674 240Q670 223 670 194V34H646Q617 34 588 26Q559 18 526 8Q495 -1 458 -8Q421 -16 376 -16Z"],"H":[0.807,"M50 0V66Q73 67 88 72Q104 77 112 95Q121 113 121 153V536Q121 563 122 588Q124 613 125 626Q109 625 85 624Q61 624 50 623V700H337V634Q315 633 299 628Q283 623 274 606Q266 588 266 547V391H541V536Q541 563 542 588Q543 613 545 626Q529 625 505 624Q481 624 470 623V700H757V634Q735 633 719 628Q703 623 694 606Q686 588 686 547V164Q686 137 685 112Q684 87 682 74Q698 76 722 76Q747 77 757 77V0H470V66Q493 67 508 72Q524 77 532 95Q541 113 541 153V315L266 312V164Q266 137 265 112Q264 87 262 74Q278 76 302 76Q327 77 337 77V0Z"],"I":[0.387,"M337 634Q315 633 299 628Q283 623 274 606Q266 588 266 547V164Q266 137 265 112Q264 87 262 74Q278 76 302 76Q327 77 337 77V0H50V66Q73 67 88 72Q104 77 112 95Q121 113 121 153V536Q121 563 122 588Q124 613 125 626Q109 625 85 624Q61 624 50 623V700H337Z"],"J":[0.451,"M144 -16Q105 -16 72 -2Q40 12 20 36Q1 60 1 91Q1 123 18 148Q36 173 70 174Q108 176 124 156Q141 135 142 109Q143 101 140 91Q138 81 133 72Q138 62 148 59Q159 56 164 56Q185 56 196 74Q208 93 208 135V536Q208 563 209 588Q210 613 212 626Q196 625 172 624Q148 624 137 623V700H424V634Q402 633 386 628Q370 623 362 606Q353 588 353 547V254Q353 110 299 47Q245 -16 144 -16Z"],"K":[0.712,"M50 0V66Q73 67 88 72Q104 77 112 95Q121 113 121 153V536Q121 563 122 588Q124 613 125 626Q109 625 85 624Q61 624 50 623V700H337V634Q315 633 299 628Q283 623 274 606Q266 588 266 547V395H338L415 526Q432 556 451 586Q470 616 483 627Q467 626 449 625Q431 624 420 623V700H665V634Q643 633 618 626Q592 619 565 598Q538 577 510 532L414 378Q434 365 450 350Q465 336 477 319L580 174Q600 146 622 122Q643 97 666 82Q689 67 711 66V0H557Q549 1 531 18Q513 35 493 59Q473 83 459 102L360 246Q347 265 332 285Q316 305 302 315H266V164Q266 137 265 112Q264 87 262 74Q278 76 302 76Q327 77 337 77V0Z"],"L":[0.604,"M50 0V66Q73 67 88 72Q104 77 112 95Q121 113 121 153V536Q121 563 122 588Q124 613 125 626Q109 625 85 624Q61 624 50 623V700H337V634Q315 633 299 628Q283 623 274 606Q266 588 266 547V164Q266 137 265 113Q264 89 262 76H396Q455 76 488 117Q522 158 522 240H589L583 0Z"],"M":[0.972,"M408 -10Q374 73 340 155Q307 237 273 319Q265 338 252 372Q240 407 226 452Q213 497 202 545Q204 489 205 440Q206 390 205 345Q205 323 205 300Q205 277 204 254Q204 232 204 210Q204 187 204 164Q204 137 202 112Q201 87 199 74Q216 76 240 76Q265 77 275 77V0H47V66Q70 67 86 72Q101 77 110 95Q118 113 118 153L124 536Q125 563 126 588Q127 613 128 626Q112 625 88 624Q64 624 53 623V700H274L425 313Q434 290 445 260Q456 229 466 200Q476 172 481 155H482Q495 190 506 223Q517 256 529 287Q568 391 606 494Q645 597 684 700H915V634Q893 633 876 628Q859 623 850 606Q842 588 843 547L858 164Q860 137 858 112Q856 87 854 74Q871 76 896 76Q920 77 930 77V0H652V66Q675 67 692 72Q708 77 716 95Q725 113 723 153L715 365Q715 377 713 406Q711 436 710 472Q708 507 707 538Q704 531 701 524Q698 518 696 511L501 -10Z"],"N":[0.773,"M582 -10 262 399Q249 416 235 435Q221 454 207 474H206L208 164Q208 137 207 112Q206 87 204 74Q220 76 244 76Q269 77 279 77V0H51V66Q74 67 90 72Q105 77 114 95Q122 113 122 153L120 536Q120 563 121 588Q122 613 124 626Q108 625 84 624Q59 624 48 623V700H205L511 314Q536 282 552 259Q569 236 581 219H582V536Q582 563 583 588Q584 613 585 626Q569 625 545 624Q521 624 510 623V700H738V634Q716 633 700 628Q684 623 676 606Q667 588 667 547V-10Z"],"O":[0.769,"M383 -16Q288 -16 222 16Q155 48 114 102Q73 155 54 220Q35 285 35 350Q35 413 56 478Q78 542 122 596Q165 650 231 683Q297 716 386 716Q477 716 543 683Q609 650 651 596Q693 541 714 477Q734 413 734 350Q734 288 712 224Q691 160 648 106Q604 51 538 18Q472 -16 383 -16ZM394 57Q446 57 481 82Q516 108 537 149Q558 190 567 238Q576 287 576 333Q576 402 564 459Q552 516 527 558Q502 599 464 622Q425 644 373 643Q322 642 287 616Q252 589 231 548Q210 506 201 457Q192 408 192 362Q192 315 202 262Q213 209 236 162Q259 115 298 86Q337 57 394 57Z"],"P":[0.639,"M50 66Q73 67 88 72Q104 77 112 95Q121 113 121 153V536Q121 563 122 588Q124 613 125 626Q109 625 85 624Q61 624 50 623V700Q121 701 192 701Q263 701 334 702Q422 703 488 679Q553 655 588 605Q624 555 622 475Q621 435 603 396Q585 358 550 326Q515 295 462 275Q409 255 338 253Q316 252 300 252Q283 252 266 253V165Q266 137 265 112Q264 87 262 74Q273 75 290 76Q307 76 324 76Q340 77 347 77V0H50ZM266 328Q277 327 288 326Q299 325 311 325Q366 325 400 344Q435 362 451 398Q467 433 467 484Q467 534 454 564Q440 594 419 608Q398 623 375 628Q352 632 333 632Q312 632 297 627Q282 622 274 605Q266 588 266 553Z"],"Q":[0.77,"M751 -218Q705 -218 678 -214Q650 -211 628 -200Q607 -188 579 -164Q537 -126 506 -92Q476 -59 446 -38Q416 -16 374 -16Q282 -16 218 16Q153 49 113 102Q73 156 54 221Q36 286 36 350Q36 413 58 478Q79 542 122 596Q166 650 232 683Q298 716 387 716Q478 716 544 683Q610 650 652 596Q694 541 714 477Q734 413 734 350Q734 300 720 248Q706 197 678 150Q650 102 608 64Q565 27 509 5Q538 5 560 1Q583 -3 605 -14Q627 -26 653 -51Q688 -83 708 -103Q729 -123 742 -134Q755 -144 766 -148Q778 -151 794 -151V-218ZM394 57Q446 57 481 82Q516 108 537 149Q558 190 568 238Q577 287 577 333Q577 402 565 459Q553 516 528 558Q503 599 464 622Q426 644 374 643Q322 642 287 616Q252 589 232 548Q211 506 202 457Q193 408 193 362Q193 315 204 262Q214 209 237 162Q260 115 298 86Q337 57 394 57Z"],"R":[0.686,"M50 0V66Q73 67 88 72Q104 77 112 95Q121 113 121 153V536Q121 563 122 588Q124 613 125 626Q109 625 85 624Q61 624 50 623V700Q121 701 192 701Q263 701 334 702Q422 703 487 682Q552 661 587 614Q622 567 620 487Q619 445 600 407Q580 369 542 340Q503 311 444 294Q463 286 482 268Q500 250 513 230L560 160Q582 126 599 106Q616 86 633 76Q650 67 672 66V0H507Q489 13 472 38Q454 62 434 94L360 214Q347 234 338 248Q328 262 318 272Q302 272 291 272Q280 272 266 272V165Q266 137 265 112Q264 87 262 74Q273 75 290 76Q307 76 324 76Q340 77 347 77V0ZM314 344Q370 344 404 360Q438 377 454 410Q469 444 469 495Q469 543 454 570Q439 598 416 612Q394 625 371 628Q348 632 333 632Q312 632 297 627Q282 622 274 605Q266 588 266 553V348Q277 347 289 346Q301 344 314 344Z"],"S":[0.598,"M454 476Q445 532 422 570Q399 607 364 626Q328 645 281 644Q238 644 206 620Q173 596 173 558Q173 527 190 504Q208 481 244 461Q280 441 335 418Q373 403 413 383Q453 363 487 336Q521 308 542 272Q563 235 563 186Q563 127 531 81Q499 35 442 10Q384 -16 307 -16Q267 -16 220 -4Q174 9 133 33L136 -9H59V225H125Q139 141 190 98Q240 56 310 56Q346 56 373 69Q400 82 415 104Q430 125 430 150Q430 185 406 208Q381 231 344 247Q308 263 270 278Q222 298 180 320Q139 343 108 372Q77 401 60 438Q43 476 43 525Q43 556 55 590Q67 623 94 652Q121 680 166 698Q211 716 277 716Q317 716 364 704Q412 692 446 668L442 709H520V476Z"],"T":[0.65,"M567 474Q567 528 552 564Q537 599 510 616Q482 634 444 633H396V164Q396 137 395 112Q394 87 392 74Q409 76 436 76Q462 77 472 77V0H180V66Q203 67 218 72Q234 77 242 95Q251 113 251 153V632H205Q148 631 115 593Q82 555 82 474H16L21 700H627L633 474Z"],"U":[0.76,"M313 634Q291 633 275 628Q259 623 250 606Q242 588 242 547V272Q242 209 256 168Q269 128 292 104Q314 81 342 71Q371 61 401 60Q456 58 495 81Q534 104 555 152Q576 200 576 274V536Q576 563 577 588Q578 613 580 626Q564 625 540 624Q515 624 504 623V700H736V634Q714 633 698 628Q682 623 674 606Q665 588 665 547V297Q665 211 644 151Q623 91 585 54Q547 17 496 0Q445 -16 385 -16Q301 -16 245 8Q189 32 156 75Q124 118 110 174Q97 230 97 294V536Q97 563 98 588Q100 613 101 626Q85 625 61 624Q37 624 26 623V700H313Z"],"V":[0.708,"M320 -6 90 531Q80 556 71 583Q62 610 62 626Q46 625 32 624Q19 624 8 623V700H303V634Q266 635 246 618Q227 601 245 557Q268 501 291 444Q314 387 337 331Q354 289 366 258Q378 226 394 188H395Q406 218 418 255Q431 292 443 326Q456 361 468 396Q481 431 494 466Q507 500 519 535Q524 552 536 581Q547 610 560 626Q544 625 519 624Q494 624 483 623V700H708V634Q674 633 649 609Q624 585 602 527Q585 483 568 438Q552 394 536 350Q519 305 502 260Q485 216 468 172Q452 127 436 83Q419 39 402 -6Z"],"W":[1.016,"M273 -6 95 533Q85 562 80 586Q74 610 74 626Q55 625 40 624Q26 624 13 623V700H308V634Q271 635 254 620Q236 605 249 559Q264 502 279 445Q294 388 309 331Q318 297 326 267Q333 237 342 189H343Q347 203 355 232Q363 261 372 294Q382 328 390 356Q397 383 400 394Q416 445 432 496Q447 547 462 598Q478 649 493 700H583Q597 654 612 608Q626 562 640 516Q654 470 668 424Q683 378 697 332Q708 298 716 262Q725 225 733 188H734Q743 220 752 254Q762 289 772 326Q779 352 786 378Q793 404 800 430Q807 457 814 483Q821 509 828 535Q834 559 844 584Q854 610 869 626Q853 625 828 624Q803 624 792 623V700H1017V634Q995 633 976 622Q956 612 940 589Q924 566 911 527Q871 394 830 261Q789 128 748 -6H659L541 352Q528 391 520 428Q511 466 503 500Q498 466 491 434Q484 403 474 369L360 -6Z"],"X":[0.699,"M35 0V66Q64 73 93 98Q122 124 159 173L275 328Q235 379 195 430Q155 481 114 532Q98 553 85 578Q72 604 64 626Q48 625 36 624Q25 624 14 623V700H318V634H308Q277 634 265 625Q253 616 256 600Q260 585 275 566Q298 538 320 510Q342 482 364 453L440 558Q461 587 474 600Q486 614 499 626Q483 625 459 624Q435 624 424 623V700H651V634Q628 631 606 618Q583 605 560 582Q537 558 510 521L414 390Q446 350 477 310Q508 270 540 230Q571 190 602 150Q619 129 633 110Q647 91 654 74Q671 76 678 76Q685 77 695 77V0H396V66Q433 66 444 75Q455 84 450 100Q444 115 429 134Q404 166 378 198Q353 231 327 263Q305 233 283 202Q261 172 239 142Q218 114 207 100Q196 86 184 74Q201 75 223 76Q245 77 255 77V0Z"],"Y":[0.667,"M203 0V66Q226 67 242 72Q257 77 266 95Q274 113 274 153V240L90 531Q76 554 64 582Q52 610 52 626Q36 625 25 624Q14 624 3 623V700H298V634Q269 636 250 628Q231 620 227 602Q223 585 239 557L315 432Q320 424 330 406Q340 389 350 370Q361 350 366 335H367Q372 347 384 371Q396 395 414 433L466 535Q471 546 480 564Q489 581 500 598Q510 616 519 627Q503 626 478 625Q453 624 442 623V700H663V634Q628 629 603 606Q578 582 549 527Q517 465 484 402Q451 339 419 277Q419 263 419 249Q419 235 419 220Q419 206 419 192Q419 178 419 164Q419 137 418 112Q417 87 415 74Q432 76 458 76Q485 77 495 77V0Z"],"Z":[0.604,"M40 0V75Q115 189 190 303Q264 417 339 531Q358 560 374 584Q390 607 409 629L238 635Q183 637 147 602Q111 568 111 487H45L51 700H560V625L272 189Q251 158 230 128Q209 97 186 70L369 66Q425 65 460 98Q495 132 495 214H561L555 0Z"],"°":[0.382,"M190 395Q141 395 104 416Q68 438 48 474Q28 510 28 556Q28 602 50 638Q73 674 110 695Q148 716 192 716Q242 716 278 695Q315 674 334 638Q354 602 354 556Q354 510 332 474Q309 438 272 416Q235 395 190 395ZM191 466Q226 466 248 493Q270 520 270 556Q270 592 248 619Q226 646 191 646Q157 646 135 619Q113 592 113 556Q113 520 135 493Q157 466 191 466Z"],"²":[0.375,"M46 302Q47 348 61 380Q75 413 98 438Q120 464 146 487Q185 522 196 552Q208 583 208 602Q208 632 195 645Q182 658 161 658Q151 658 141 653Q131 648 127 642Q135 635 138 626Q141 616 141 611Q141 598 129 580Q117 563 90 563Q68 564 56 580Q43 595 43 617Q43 638 58 661Q74 684 104 700Q135 716 179 716Q214 716 246 706Q277 695 297 672Q317 648 317 609Q317 575 294 547Q272 519 237 492Q202 465 165 432Q151 420 144 410Q138 400 131 386L254 384Q263 384 270 386Q276 389 280 397Q283 405 283 421H331L325 302Z"],"³":[0.365,"M168 292Q107 292 72 322Q36 352 36 389Q36 411 50 428Q64 445 86 446Q114 447 124 430Q134 414 134 396Q134 391 131 380Q128 368 120 361Q128 351 142 348Q156 346 164 346Q193 346 210 365Q227 384 227 413Q227 434 218 450Q209 467 192 476Q174 485 147 485Q140 485 130 484Q119 484 113 484V538Q122 538 131 538Q140 537 148 537Q173 537 188 548Q202 559 208 574Q214 590 213 605Q213 632 200 647Q187 662 162 662Q149 662 140 658Q130 654 126 650Q134 644 137 634Q140 624 140 619Q140 606 130 588Q119 571 91 572Q69 573 56 587Q42 601 42 623Q42 642 56 664Q71 685 101 700Q131 716 178 716Q235 716 274 690Q313 664 313 611Q313 583 291 557Q269 531 237 523Q284 513 307 487Q330 461 332 423Q334 368 292 330Q251 292 168 292Z"]}`)},xu=window.solid,{W:Su,H:Cu,c:X,seconds:wu}=xu,Tu=100,Eu=e=>(e-Su/2)/Tu,Du=e=>(Cu/2-e)/Tu,Ou=(e,t=0,n=1)=>Math.min(n,Math.max(t,e)),ku=(e,t,n)=>e+(t-e)*n,Au=(e,t,n)=>{let r=Ou((e-t)/(n-t));return r*r*r*(r*(6*r-15)+10)},ju=(e,t,n=11,r=6.5)=>{let i=e-t;return i<=0?0:1-Math.exp(-r*i)*Math.cos(n*i)},Mu=11,Z=()=>(Mu=Mu*16807%2147483647)/2147483647,Nu=(e,t,n)=>new U(e,t,n),Pu=e=>new J(e),Fu=Su>Cu,Iu=Pu(X.sky).getHSL({}).l<.35,Lu=new ql({antialias:!0,preserveDrawingBuffer:!0,powerPreference:`high-performance`});Lu.setPixelRatio(1),Lu.setSize(Su,Cu),Lu.shadowMap.enabled=!0,Lu.shadowMap.type=2,Lu.toneMapping=7,Lu.toneMappingExposure=Iu?1.1:1,Lu.domElement.style.cssText=`position:absolute;left:0;top:0;z-index:-1`,document.body.prepend(Lu.domElement);var Q=new Ct,Ru=[],zu=(e,t,n=0,r={})=>new ma({color:e,roughness:t,metalness:n,...r}),Bu=(e,t={})=>zu(e,.24,0,{clearcoat:1,clearcoatRoughness:.06,...t}),$=(e,t,n=Q,r=0,i=0,a=0,o=!0)=>{let s=new Zn(e,t);return s.position.set(r,i,a),s.castShadow=s.receiveShadow=o,n.add(s),s},Vu=(e,t,n)=>{let r=Object.assign(document.createElement(`canvas`),{width:e,height:t});n(r.getContext(`2d`),e,t);let i=new wr(r);return i.colorSpace=A,i},Hu=e=>Vu(8,1024,(t,n,r)=>{let i=t.createLinearGradient(0,0,0,r);e.forEach(([e,t])=>i.addColorStop(e,t)),t.fillStyle=i,t.fillRect(0,0,n,r)}),Uu=(e,t,n=1)=>{let r=Pu(e).getHSL({});return Pu(e).setHSL(r.h,Ou(r.s*n),Ou(r.l*t))},Wu=e=>`#${Pu(e).getHexString()}`,Gu=(e,t,n,r)=>new Zl(e,t,n,6,Math.min(r,e/2.01,t/2.01,n/2.01)),Ku=(e={})=>zu(16055295,.12,0,{transmission:1,thickness:1.1,ior:1.31,attenuationColor:Pu(10476799),attenuationDistance:2.6,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1.2,...e});function qu(){let e=new Ct,t=$(new ta(30,32,16),new Nn({map:Hu([[0,Wu(Uu(X.sky,Iu?1.6:1.05))],[.5,Wu(Uu(X.back,Iu?1:.9))],[1,Wu(Uu(X.ground,.6))]]),side:1}),e);t.rotation.y=1;let n=(t,n,r,i,a,o,s=16777215)=>{$(new Qi(i,a),new Nn({color:Pu(s).multiplyScalar(o),side:2}),e,t,n,r).lookAt(0,0,0)};n(-9,13,9,12,7,Iu?5:7),n(15,5,7,3,14,Iu?3.4:4),n(-16,2,-3,2.4,16,3,Iu?X.main:16777215),n(2,17,-8,16,3,3);let r=new cs(Lu),i=r.fromScene(e,.012).texture;return r.dispose(),i}Q.environment=qu(),Q.environmentIntensity=Iu?.75:.85;var Ju=new ao(Iu?14674175:16773596,Iu?2.1:2.9);Ju.position.set(-7,14,11),Ju.castShadow=!0,Ju.shadow.mapSize.set(4096,4096),Ju.shadow.bias=-4e-4,Ju.shadow.normalBias=.03,Ju.shadow.radius=6,Ju.shadow.intensity=Iu?.7:.62,Object.assign(Ju.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:1,far:50}),Q.add(Ju,Ju.target);var Yu=new ao(Pu(X.accent),Iu?1.6:.9);Yu.position.set(9,4,-7),Q.add(Yu);var Xu=4.2;function Zu(e){let{paths:t}=new $l().parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${e}</svg>`),n=new mt,r=t.filter(e=>e.userData.style.fill&&e.userData.style.fill!==`none`),i=Math.min(.42,4.5/Math.max(1,r.length));r.forEach((e,t)=>{let r=(e.userData.style.fillOpacity??1)*(e.userData.style.opacity??1),a=Bu(e.color,r<.95?{transparent:!0,opacity:r,depthWrite:!1}:{}),o=Xu+t*i;for(let t of $l.createShapes(e)){let e=.34,r;try{r=new qi(t,{depth:Math.max(.1,o-e*2),bevelEnabled:!0,bevelSize:e*.8,bevelOffset:-.272,bevelThickness:e,bevelSegments:3,curveSegments:10})}catch{continue}r.translate(0,0,-(o-e*2)/2),$(yu(r,.7),a,n)}});let a=new mt;n.position.set(-16,16,0),n.scale.y=-1;for(let e of n.children)e.material.side=2;a.add(n),a.scale.setScalar(1/32);let o=new mt;return o.add(a),o}function Qu(){let e=new mt,t=.66;$(Gu(t,t,t,.06),Ku({thickness:.6}),e);let n=new ma({color:16777215,roughness:.35,transparent:!0,opacity:.34,side:2,emissive:12577279,emissiveIntensity:.25});for(let r=0;r<22;r++)$(new kr(.02+Z()*.07,5+r%4),n,e,(Z()-.5)*t*.8,(Z()-.5)*t*.8,(Z()-.5)*t*.8,!1).rotation.set(Z()*6,Z()*6,Z()*6);let r=new ma({color:16777215,roughness:.1,emissive:14218495,emissiveIntensity:.3});for(let n=0;n<40;n++){let n=Z()*6.3,i=Z()*.16;$(new ta(.004+Z()*.007,8,6),r,e,Math.cos(n)*i,(Z()-.5)*t*.75,Math.sin(n)*i,!1)}e.rotation.set(.1,.6,0);let i=new mt;return i.add(e),i}function $u(){let e=new mt,t=new Xi(.5,2),n=t.attributes.position,r=Nu(0,0,0);for(let e=0;e<n.count;e++){r.fromBufferAttribute(n,e);let t=Math.sin(r.x*9+1)*Math.sin(r.y*7+2)*Math.sin(r.z*8+3),i=r.y>.28?.72:1;r.multiplyScalar(1+t*.22).multiply(Nu(.92*i,1,.8*i)),n.setXYZ(e,r.x,r.y,r.z)}return t.computeVertexNormals(),$(t,zu(15136511,.3,0,{flatShading:!0,clearcoat:.7,clearcoatRoughness:.2,emissive:8178162,emissiveIntensity:.12}),e),e}var ed=(e,t)=>(e.userData.b=t,e.onBeforeCompile=e=>{e.uniforms.b=t,e.vertexShader=`uniform float b;\n${e.vertexShader.replace(`#include <begin_vertex>`,`vec3 transformed=position;float k=clamp((.6-position.z)/2.2,0.,1.);transformed.x+=sin(b-position.z*-1.6)*.34*k*k;`)}`},e);function td(e){let[t,n]=e===`tropical-fish`?[16760878,4164848]:e===`blowfish`?[15843962,13208133]:[16742959,16753229],r=new Zi(new ai([[0,1],[.13,.9],[.27,.62],[.34,.25],[.31,-.1],[.2,-.5],[.09,-.85],[.05,-1]].map(e=>new H(...e))).getPoints(30).map(e=>new H(Math.max(0,e.x),e.y)),28);r.rotateX(Math.PI/2),r.scale(.62,1.12,1);let i=e=>{let t=new $i(new li(e.map(e=>new H(...e))),8);return t.rotateY(-Math.PI/2),t},a={value:0},o=new mt;$(r,ed(zu(t,.3,0,{clearcoat:.8,clearcoatRoughness:.2,iridescence:.5}),a),o);let s=ed(zu(n,.45,0,{side:2,transparent:!0,opacity:.94}),a);$(i([[-.95,0],[-1.25,.18],[-1.62,.52],[-1.5,.08],[-1.5,-.08],[-1.62,-.52],[-1.25,-.18]]),s,o),$(i([[.3,.3],[0,.62],[-.45,.5],[-.5,.22]]),s,o),$(i([[.15,-.3],[-.05,-.52],[-.4,-.42],[-.35,-.2]]),s,o);for(let e of[-1,1])$(new ta(.075,16,12),zu(16777215,.1),o,e*.115,.1,.66),$(new ta(.045,14,10),zu(659224,.05),o,e*.165,.1,.69);o.rotation.y=-Math.PI/2+.22,o.position.x=.11,o.scale.setScalar(.37);let c=new mt;return c.add(o),c.userData.swim=e=>{a.value=e*7},c}function nd(e){let t=new Image;t.src=e,t.hidden=!0,document.body.append(t);let n=new Pe(t);n.colorSpace=A,n.anisotropy=8;let r=new mt,i=$(Gu(1,1,.05,.02),Bu(16777215),r),a=$(new Qi(.94,.94),new Nn({map:n,toneMapped:!1}),r,0,0,.027,!1),o=!1;return Ru.push(()=>{if(o||!t.naturalWidth)return;o=!0;let e=t.naturalWidth/t.naturalHeight,[r,s]=e>1?[1,1/e]:[e,1];i.scale.set(r,s,1),a.scale.set(r-.02,s-.02,1),n.needsUpdate=!0}),r}var rd={ice:Qu,iceberg:$u,fish:td,"tropical-fish":td,blowfish:td},id=e=>e.photo?nd(e.photo):rd[e.thing]?.(e.thing)||Zu(e.svg),ad=new no(30,Su/Cu,.1,400),od={x:0,y:0,z:27};function sd(){ad.position.set(od.x,od.y,od.z),ad.updateMatrixWorld();let e=.5,t=e/od.z,n=Su/Tu/2,r=Cu/Tu/2;ad.near=e,ad.projectionMatrix.makePerspective((-n-od.x)*t,(n-od.x)*t,(r-od.y)*t,(-r-od.y)*t,e,ad.far),ad.projectionMatrixInverse.copy(ad.projectionMatrix).invert()}var cd=(e,t,n)=>{let r=(26-n)/26;return Nu(Eu(e)*r,od.y+(Du(t)-od.y)*r,n)};function ld(e,t,n,r=90){let i=new Jl(new Qi(r,r),{textureWidth:Su,textureHeight:Cu,multisample:4});i.rotation.x=-Math.PI/2,i.position.y=e,Q.add(i);let a=$(new Qi(r,r),zu(t,.6,0,{transparent:!0,opacity:n}),Q,0,e+.004,0);a.castShadow=!1,a.rotation.x=-Math.PI/2}var ud=[];function dd({x:e,y:t,z:n},r){let i=new mt,a=zu(Iu?Uu(X.back,1.25):16777215,.95,0,{sheen:.4});for(let[e,t,n,r]of[[-1.1,0,0,.62],[-.35,.32,.1,.85],[.5,.2,-.1,.75],[1.2,-.05,.05,.55],[.1,-.15,.3,.6]])$(new ta(r,28,20),a,i,e,t,n).receiveShadow=!1;i.position.set(e,t,n),i.scale.setScalar(r),Q.add(i),ud.push([i,e,.12+Z()*.12])}function fd(e){let t=Du(e);od.y=t+5.6;let n=Wu(X.back);Q.background=Hu([[0,Wu(X.sky)],[.62,n],[1,n]]),Q.fog=new St(Pu(X.back),34,62);let r=t-.42,i=Fu?11:6.6;ld(r,Uu(X.ground,Iu?.9:1.02),Iu?.76:.84);let a=$(new Ar(i,i+.12,.4,160),zu(Uu(X.ground,Iu?1.25:1.16),.2,0,{clearcoat:1,clearcoatRoughness:.12}),Q,0,t-.21,0);a.scale.z=Fu?.42:.72;let o=$(new na(i+.07,.07,16,200),Bu(X.accent),Q,0,r+.09,0);if(o.rotation.x=Math.PI/2,o.scale.y=a.scale.z,!Fu){let e=$(new na(i*2.55,.05,12,240),Bu(X.accent),Q,0,r+.03,0);e.rotation.x=Math.PI/2,e.scale.y=a.scale.z}let s=[Bu(X.main),Bu(X.accent),Bu(Uu(X.back,1.05)),Bu(X.water)];for(let[e,t,n,i]of Fu?[[-8.2,7.5,.42,0],[-7.3,8.3,.24,1],[8,7.8,.36,2],[7.2,8.6,.2,0]]:[[-3.1,8.6,.46,0],[-2.2,9.8,.26,1],[2.9,9.4,.6,2],[1.9,10.6,.24,0],[3.5,11,.3,1],[-3.2,11.8,.32,3],[-1.6,14.6,.34,2],[1.5,13.6,.22,1],[2.5,15.4,.42,0],[-2.6,16.2,.2,1],[.3,16.6,.24,3]])$(new ta(n,48,32),s[i],Q,e,r+n,t);let c=$(new Ar(Su>Cu?7.2:5.4,Su>Cu?7.2:5.4,.5,96),zu(Uu(X.back,Iu?1.35:1.08),.55),Q,0,t+(Su>Cu?4.2:4.6),-8);c.rotation.x=Math.PI/2,Iu?pd():(dd(cd(Su*.08,xu.top+120,-10),1.15),dd(cd(Su*.93,xu.top+270,-12),1.25))}function pd(){let e=new xn;e.setAttribute(`position`,new sn(Array.from({length:700},()=>[(Z()-.5)*110,Z()*50-6,-58]).flat(),3)),Q.add(new xr(e,new gr({color:16777215,size:.2,fog:!1,transparent:!0,opacity:.8})))}var md=(e,t,n,r,i)=>{let a=zu(i?3107672:Uu(X.main,.9),.8),o=zu(7031349,.9),s=zu(16186367,.7);for(let c=0;c<t;c++){let l=new mt;l.position.set((c/(t-1)-.5)*(Su>Cu?40:26)+(Z()-.5)*2,e,ku(n,r,Z())),l.scale.setScalar(.9+Z()*.7),Q.add(l),$(new Ar(.1,.14,.7,10),o,l,0,.2,0);for(let e=0;e<4;e++)$(new jr(.95-e*.2,1,18),a,l,0,.95+e*.55,0),i&&$(new jr(.8-e*.18,.62,18),s,l,0,1.17+e*.55,0)}};function hd(){let e=Wu(Iu?Uu(X.back,1.2):Uu(X.sky,1.06));Q.background=Hu([[0,Wu(Iu?X.sky:Uu(X.sky,.86,1.25))],[.55,e],[1,e]]);let t=$(new kr(Iu?1.5:1.8,64),new Nn({color:Pu(Iu?16183766:16771502).multiplyScalar(1.25),fog:!1}),Q,0,0,0,!1);t.visible=!xu.bare,t.position.copy(cd(Su*.83,xu.top+(Su>Cu?100:130),-40)),Iu&&pd();for(let[e,t,n,r]of[[.1,90,-14,1.2],[.56,200,-18,1.35],[.98,170,-20,1.1]])dd(cd(Su*e,xu.top+t,n),r)}var gd=(e,t,n,r,i)=>{for(let a=0;a<n;a++){let o=$(new ta(i*(.8+Z()*.5),48,32),zu(t,.85),Q,(a/(n-1)-.5)*60,e-i*.55,r-Z()*8);o.scale.y=.75}};function _d(e){let t=Du(e);od.y=t+5,hd(),Q.fog=new St(Pu(Uu(X.sky,1.02)),45,110);let n=new Qi(140,70,120,60),r=n.attributes.position;for(let e=0;e<r.count;e++){let t=Ou((r.getY(e)-8)/14);r.setZ(e,t*(.8*Math.sin(r.getX(e)*.35+1)+.6*Math.sin(r.getY(e)*.4)))}n.computeVertexNormals();let i=$(n,zu(X.ground,.85),Q,0,t,-14);i.rotation.x=-Math.PI/2,gd(t,Uu(X.back,.97),7,-44,9),md(t,Su>Cu?15:10,-24,-12,!1);let a=new jr(.035,.36,5);a.translate(0,.18,0);let o=new lr(a,zu(Uu(X.ground,.82),.8),4200),s=new pt;for(let e=0;e<4200;e++)s.position.set((Z()-.5)*24,t,19-Z()*30),s.rotation.set((Z()-.5)*.6,0,(Z()-.5)*.6),s.scale.setScalar(.6+Z()),s.updateMatrix(),o.setMatrixAt(e,s.matrix);o.castShadow=o.receiveShadow=!0,Q.add(o);for(let e=0;e<26;e++){let e=$(new Xi(.1+Z()*.22,2),zu(Uu(X.back,.85,.4),.9),Q,(Z()-.5)*16,t+.03,17-Z()*22);e.scale.y=.6}let c=[16777215,X.accent,16748464].map(e=>zu(e,.5));for(let e=0;e<60;e++){let n=new mt,r=.7+Z()*.7;n.position.set((Z()-.5)*15,t,17-Z()*17),n.scale.setScalar(r),Q.add(n);for(let t=0;t<6;t++)$(new ta(.055,12,8),c[e%3],n,Math.cos(t*1.047)*.075,.36,Math.sin(t*1.047)*.075).scale.y=.5;$(new ta(.045,12,8),zu(16763176,.5),n,0,.375,0)}}function vd(e){let t=Du(e);od.y=t+4.4,Q.background=Pu(X.sky);let n=$(new Qi(80,60),zu(X.sky,.9),Q,0,0,-9);n.castShadow=!1;let r=cd(0,xu.top+60,-8.9).y,i=t+1.6,a=Eu(Su*(Fu?.78:.72)),o=Fu?5.4:4.4,s=Math.max(3,Math.min(Fu?5.2:5.6,r-i)),c=Math.min(t+(Fu?4.6:5.6),r-s/2);$(new Qi(o,s),new Nn({map:Hu([[0,Wu(Uu(X.water,1.5))],[1,Wu(Uu(X.water,1.9,.7))]])}),Q,a,c,-8.9,!1);let l=Bu(Iu?Uu(X.back,1.5):16777215);for(let[e,t,n,r]of[[-o/2,0,.32,s+.32],[o/2,0,.32,s+.32],[0,s/2,o,.32],[0,-s/2,o+.9,.34],[0,0,.18,s],[0,0,o,.18]])$(Gu(n,r,.4,.06),l,Q,a+e,c+t,-8.7);let u=$(Gu(2.4,3,.2,.06),Bu(X.main),Q,Eu(Su*(Fu?.17:.2)),c+.5,-8.7);$(new kr(.7,48),zu(X.accent,.6),u,0,0,.11,!1);let d=$(Gu(Fu?21:12,.55,9,.2),zu(Uu(X.ground,1.05),.32,0,{clearcoat:.8,clearcoatRoughness:.18}),Q,0,t-.275,.6);d.receiveShadow=!0;for(let e of[-1,1])$(new Ar(.28,.2,12,24),zu(Uu(X.ground,.8),.4),Q,e*(Fu?9:4.6),t-6.4,2.6);let f=$(new Qi(80,40),zu(Uu(X.back,.85),.7),Q,0,t-9,0);f.rotation.x=-Math.PI/2}function yd(e,t){let n=Du(e);od.y=n+2.6,hd();let r=3.2,i=new Qi(90,50,110,60);i.rotateX(-Math.PI/2),i.translate(0,0,-21.8);let a=i.attributes.position.array.slice(),o=(e,t,n)=>.07*Math.sin(e*1.1+n*1.6)+.05*Math.sin(t*1.5-n*1.9+e*.6)+.03*Math.sin(e*2.9-n*2.4),s=$(i,t?zu(Uu(X.ground,1.02,.8),.22,0,{clearcoat:1,clearcoatRoughness:.1}):zu(Uu(X.water,1.05),.06,0,{clearcoat:1,envMapIntensity:1.5,transparent:!0,opacity:.93}),Q,0,n,0);s.castShadow=!1,t||Ru.push(e=>{let t=i.attributes.position;for(let n=0;n<t.count;n++)t.setY(n,o(a[n*3],a[n*3+2],e));t.needsUpdate=!0,i.computeVertexNormals()});let c=Du(Cu)-3,l=Du(Cu>Su?1560:985);$(new Qi(90,n-c),new Nn({map:Hu([[0,Wu(Uu(X.water,1.32))],[.28,Wu(X.water)],[.7,Wu(X.deep)],[1,Wu(Uu(X.deep,.62))]]),fog:!1}),Q,0,(n+c)/2,-9,!1);let u=$(new Qi(90,13),new Nn({color:Uu(X.water,1.4),side:2,transparent:!0,opacity:.55}),Q,0,n-.03,-3,!1);if(u.rotation.x=Math.PI/2,t){let e=.74,t=Vu(2048,128,e=>{let t=e.createLinearGradient(0,0,0,128);[[0,`#ffffff`],[.35,`#d3f1ff`],[1,`#86d3f2`]].forEach(e=>t.addColorStop(...e)),e.fillStyle=t,e.fillRect(0,0,2048,128);for(let t=0;t<420;t++)e.fillStyle=`rgba(255,255,255,${.15+Z()*.5})`,e.beginPath(),e.ellipse(Z()*2048,Z()*128,1+Z()*3,2+Z()*9,0,0,7),e.fill();e.strokeStyle=`rgba(255,255,255,.8)`;for(let t=0;t<50;t++){e.lineWidth=.6+Z()*2,e.beginPath();let t=Z()*2048,n=0;for(e.moveTo(t,n);n<128;)t+=Z()*44-22,n+=Z()*30,e.lineTo(t,n);e.stroke()}});$(new Qi(26,e),zu(16777215,.16,0,{map:t,clearcoat:1,emissive:9428223,emissiveIntensity:.16}),Q,0,n-e/2+.01,3.21,!1);let r=zu(16186367,.75,0,{sheen:1,sheenColor:Pu(13625087)});for(let e=0;e<16;e++)$(new ta(.9+Z()*1.6,28,14),r,Q,(Z()-.5)*26,n,-6-Z()*16).scale.set(1.5,.09,.8);gd(n,15989247,8,-38,8),md(n,Su>Cu?17:11,-26,-17,!0);let i=new lr(new ta(.05,8,6),new Nn({color:16777215}),260),a=new pt,o=Array.from({length:260},()=>[(Z()-.5)*26,Z()*14,4-Z()*18,Z()*6,.5+Z()]);Q.add(i),Ru.push(e=>{o.forEach(([t,r,o,s,c],l)=>{a.position.set(t+Math.sin(e*.9+s)*.35,n+(r-e*.85*c+140)%14,o),a.scale.setScalar(c),a.updateMatrix(),i.setMatrixAt(l,a.matrix)}),i.instanceMatrix.needsUpdate=!0})}else{gd(n,Uu(bd,1.1),7,-42,8);let e=new Qi(26,1,160,1),t=$(e,new Nn({color:Uu(X.water,1.1),transparent:!0,opacity:.2,depthWrite:!1}),Q,0,0,r,!1);t.renderOrder=5;let i=new lr(new ta(.045,8,6),new Nn({color:16777215,transparent:!0,opacity:.8}),420),a=new pt;Q.add(i),Ru.push(t=>{let s=e.attributes.position;for(let e=0;e<=160;e++){let i=s.getX(e);s.setY(e,n+o(i,r,t)),s.setY(e+161,c)}s.needsUpdate=!0;for(let e=0;e<420;e++){let s=(e/419-.5)*24;a.position.set(s,n+o(s,r,t),r),a.scale.set(1.6,.6,.6),a.updateMatrix(),i.setMatrixAt(e,a.matrix)}i.instanceMatrix.needsUpdate=!0})}let d=Hu([[0,`rgba(220,250,255,0)`],[.2,`rgba(220,250,255,.6)`],[1,`rgba(140,215,255,0)`]]);for(let e=0;e<9;e++){let t=$(new Qi(.7+Z()*1.3,11),new Nn({map:d,transparent:!0,depthWrite:!1,blending:2,side:2}),Q,(e/8-.5)*(Su>Cu?20:12)+Z(),n-5.6,-2.5-Z()*4,!1);t.rotation.z=.2,Ru.push(n=>{t.material.opacity=.2+.13*Math.sin(n*1.1+e*1.7)})}let f=new Qi(60,16,120,50),p=f.attributes.position;for(let e=0;e<p.count;e++)p.setZ(e,.3*Math.sin(p.getX(e)*.7)+.2*Math.sin(p.getY(e)*1.1+p.getX(e)*.3));f.computeVertexNormals();let m=$(f,zu(14728580,.95),Q,0,l,-1);m.rotation.x=-Math.PI/2+.12;let h=$(new Qi(60,20),zu(13609068,.95),Q,0,l-10.7,6.5);h.castShadow=!1;for(let e=0;e<26;e++){let t=$(new Xi(.18+Z()*.42,2),zu([9280166,11122111,7307148][e%3],.85),Q,(Z()-.5)*(Su>Cu?24:13),l+.1,5-Z()*9);t.scale.y=.62}for(let e=0;e<34;e++){let t=1+Z()*2.2,n=new Qi(.15,t,1,12);n.translate(0,t/2,0);let r=e%2?1:-1,i=$(n,new pa({color:[2794378,3981455,2067078][e%3],side:2,roughness:.6}),Q,r*(Su/Tu/2)*(.62+Z()*.5),l-.1,3-Z()*5);i.rotation.y=Z()*3;let a=n.attributes.position.array.slice(),o=Z()*6;Ru.push(e=>{let t=n.attributes.position;for(let n=0;n<t.count;n++){let r=a[n*3+1];t.setX(n,a[n*3]+.07*r*r*Math.sin(e*1.5+o+r))}t.needsUpdate=!0})}let g=new lr(new ta(.05,10,8),zu(15268863,.05,0,{transparent:!0,opacity:.7}),40),_=new pt,v=Array.from({length:40},()=>[(Z()-.5)*(Su>Cu?18:10),Z(),Z()*4-2,Z()*6,.4+Z()]);Q.add(g),Ru.push(e=>{v.forEach(([r,i,a,o,s],c)=>{let u=(i+e*.1*(1+s))%1;_.position.set(r+.08*Math.sin(e*3+o),ku(l,n-(t?.8:.1),u),a),_.scale.setScalar(s),_.updateMatrix(),g.setMatrixAt(c,_.matrix)}),g.instanceMatrix.needsUpdate=!0}),Q.fog=new St(Pu(Uu(X.sky,1.02)),50,120)}var bd=`#5aa36c`;({studio:fd,land:_d,room:vd,water:e=>yd(e,!1),ice:e=>yd(e,!0)})[xu.place](xu.line);for(let[e,t]of xu.things.entries()){let n=id(t),r=t.size/Tu,i=new mt;i.add(n),Q.add(i);let a=Eu(t.x),o=Du(t.y),s=t.z??0,c=t.photo?.16:.34;Ru.push(l=>{let u=Math.max(1e-4,ju(l,t.at));n.scale.setScalar(r*u);let d=t.from?(1-Au(l,t.at-.05,t.at+1.35))*(-t.from/Tu):0,f=t.bob?Math.sin(l*1.9+e*1.3)*(t.bob/Tu):0;i.position.set(a+(t.way||0)/Tu*(l/wu),o+d+f+(t.hang?t.hang(l):0),s),t.ride&&(i.position.y+=xd(l)*t.ride/Tu),n.rotation.y=c*Math.sin(l*.9+e*2.1+.6)+(1-u)*1.6,n.rotation.z=t.turn?Math.sin(l*1.4+e)*t.turn*.0175:0,n.userData.swim?.(l+e)})}var xd=()=>0;if(xu.balance){let e=xu.balance,t=zu(15904842,.22,1),n=Bu(Uu(X.main,Iu?.6:.75)),r=Du(e.pivot),i=Du(e.foot),a=e.beam/Tu;$(new Ar(1.25,1.45,.26,80),n,Q,0,i+.13,0),$(new Ar(.1,.16,r-i,40),t,Q,0,(r+i)/2,0),$(new ta(.27,40,24),t,Q,0,r,0);let o=new mt;o.position.y=r,Q.add(o),$(new Ar(.09,.09,a*2,30),t,o).rotation.z=Math.PI/2;for(let e of[-1,1])$(new ta(.16,24,16),t,o,e*a,0,0);let s=e.tip/Tu/2;xd=t=>t<e.at?0:1-Math.exp(-2.6*(t-e.at))*Math.cos(5.6*(t-e.at));let c=[-1,1].map(n=>{let r=new mt;Q.add(r);let i=e.drop/Tu,a=e.plate/Tu;$(new Ar(a,a*.84,.16,70),t,r,0,-i-.08,0);for(let e=0;e<3;e++){let n=e*2.094+.5,o=Nu(Math.cos(n)*a*.95,-i,Math.sin(n)*a*.95),s=$(new Ar(.018,.018,o.length(),8),t,r);s.position.copy(o).multiplyScalar(.5),s.quaternion.setFromUnitVectors(Nu(0,1,0),o.clone().normalize().negate())}return r});Ru.unshift(t=>{let n=xd(t)*s*e.way;o.rotation.z=-Math.asin(Ou(n/a,-.6,.6)),c[0].position.set(-Math.cos(o.rotation.z)*a,r+n,0),c[1].position.set(Math.cos(o.rotation.z)*a,r-n,0)})}for(let e of xu.boxes||[]){let t=e.size/Tu,n=Eu(e.x),r=Du(e.y),i=$(Gu(t,t,t*.62,.16),zu(16777215,.05,0,{transparent:!0,opacity:.16,clearcoat:1,side:2,depthWrite:!1,envMapIntensity:1.6}),Q,n,r,0,!1);i.renderOrder=4,$(Gu(t,t,.12,.05),zu(Iu?Uu(X.back,1.2):X.paper,.6),Q,n,r,-t*.31);let a=Bu(Iu?16777215:Uu(X.main,.8));for(let e of[-1,1])for(let i of[-1,1])$(new Ar(.05,.05,t,12),a,Q,n+e*t/2,r,i*t*.31);for(let e of[-1,1]){for(let i of[-1,1])$(new Ar(.05,.05,t,12),a,Q,n,r+e*t/2,i*t*.31).rotation.z=Math.PI/2;for(let i of[-1,1])$(new Ar(.05,.05,t*.62,12),a,Q,n+i*t/2,r+e*t/2,0).rotation.x=Math.PI/2}let o=new lr(new ta(1.3,32,24),Bu(e.second?X.accent:X.water),e.dots.length),s=new pt;o.castShadow=o.receiveShadow=!0,o.frustumCulled=!1,Q.add(o),Ru.push(n=>{e.dots.forEach(([r,i,a],c)=>{let l=e.at+.15+c*.6/e.dots.length,u=(1-Au(n,l,l+.5))*1.4;s.position.set(Eu(r)+.05*Math.sin(n*2.1+c*2),Du(i)+.06*Math.sin(n*2.6+c)+u,t*.2*Math.sin(c*2.4)),s.scale.setScalar(Math.max(1e-4,a/Tu*ju(n,l))),s.updateMatrix(),o.setMatrixAt(c,s.matrix)}),o.instanceMatrix.needsUpdate=!0})}if(xu.tank){let e=xu.tank,t=e.w/Tu,n=e.h/Tu,r=Eu(e.x),i=Du(e.foot),a=Math.min(t,3.4),o=$(Gu(t+.16,n,a+.16,.14),zu(16777215,.04,0,{transparent:!0,opacity:.14,clearcoat:1,depthWrite:!1,envMapIntensity:1.8}),Q,r,i+n/2,0,!1);o.renderOrder=6;for(let e of[-1,1])for(let o of[-1,1])$(new Ar(.05,.05,n,12),Bu(16777215),Q,r+e*(t+.1)/2,i+n/2,o*(a+.1)/2);$(Gu(t+.7,.22,a+.7,.1),Bu(Uu(X.main,Iu?.7:.85)),Q,r,i-.11,0);let s=$(new Zl(t,1,a,4,.03),zu(Uu(X.water,Iu?1.5:1.02),.04,0,{transparent:!0,opacity:Iu?.82:.68,emissive:Pu(X.water),emissiveIntensity:Iu?.35:0,clearcoat:1,envMapIntensity:1.5,depthWrite:!1}),Q,r,0,0);s.renderOrder=5;let c=Bu(X.accent);for(let[n,o,s]of[[0,a/2+.12,0],[0,-a/2-.12,0],[t/2+.12,0,1],[-t/2-.12,0,1]])$(new Or(s?.09:t+.33,.09,s?a+.33:.09),c,Q,r+n,i+e.was/Tu,o,!1);Ru.push(t=>{let n=ku(e.was,e.now,Au(t,e.at,e.at+1.5))/Tu;s.scale.y=n,s.position.y=i+n/2})}for(let e of xu.bars||[]){let t=e.w/Tu,n=e.h/Tu,r=Du(e.foot),i=$(Gu(t,1,Math.min(t,1.7),.12),Bu(e.best?X.accent:X.main),Q,Eu(e.x),0,0),a=i.geometry.attributes.position.array.slice();Ru.push(t=>{let o=Math.max(.02,n*ju(t,e.at,7,5.5)),s=i.geometry.attributes.position;for(let e=0;e<s.count;e++)s.setY(e,a[e*3+1]+(a[e*3+1]>0?o-.5:.5));s.needsUpdate=!0,i.position.y=r,i.visible=t>=e.at}),e.best&&(i.material.emissive=Pu(X.accent).multiplyScalar(.12))}for(let e of xu.arrows||[]){let t=Nu(Eu(e.x1),Du(e.y1),0),n=Nu(Eu(e.x2),Du(e.y2),0).clone().sub(t),r=n.length(),i=new mt,a=Bu(X.accent);i.position.copy(t),i.quaternion.setFromUnitVectors(Nu(0,1,0),n.clone().normalize()),Q.add(i);let o=$(new Ar(.09,.09,1,24),a,i),s=$(new jr(.27,.5,32),a,i);Ru.push(t=>{let n=Math.max(.001,Au(t,e.at-.35,e.at+.15)),a=Math.max(.01,(r-.4)*n);o.scale.y=a,o.position.y=a/2,s.position.y=a+.2,i.visible=n>.01})}for(let e of xu.steps||[])$(new Ar(e.w/Tu/2,e.w/Tu/2+.14,.3,80),Bu(Uu(X.back,Iu?1.4:1.12)),Q,Eu(e.x),Du(e.y)-.15,0);if(xu.number){let e=xu.number,t=e.size/Tu,n=bu[e.font]||bu.Nunito,r=Bu(X.main,{roughness:.18}),i=Bu(X.accent),a=new Map,o=e=>{if(!a.has(e)){let[t,r]=n[e]||[.3,``],{paths:i}=new $l().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${r}"/></svg>`),o=i.flatMap(e=>$l.createShapes(e)).map(e=>yu(new qi(e,{depth:200,bevelEnabled:!0,bevelSize:14,bevelOffset:-6,bevelThickness:26,bevelSegments:5,curveSegments:12}),.6));a.set(e,{wide:t,geo:o})}return a.get(e)},s=new mt;Q.add(s);let c=``,l=n=>{if(n===c)return;c=n,s.clear();let a=0;for(let[c,l]of[...n].entries()){let{wide:u,geo:d}=o(l),f=c>=n.length-e.unit.length?.62:1,p=new mt;for(let e of d)$(e,f<1?i:r,p);p.scale.setScalar(f*t/1e3),p.position.set(a,0,-.1*t),s.add(p),a+=u*f*t+.02*t}for(let e of s.children)e.position.x-=a/2};Ru.push(n=>{let r=Au(n,e.at,e.at+1.4);l(e.counts?`${e.sign}${Math.round(e.value*r)}${e.unit}`:`${e.sign}${e.digits}${e.unit}`);let i=Math.max(1e-4,ju(n,e.at));s.scale.setScalar(i),s.position.set(0,Du(e.y)-.36*t*i,.3),s.rotation.y=.16*Math.sin(n*.9+.4)})}var Sd=new pu(Lu,new Le(Su,Cu,{type:d,samples:4}));Sd.addPass(new gu(Q,ad)),Sd.addPass(new vu(new H(Su,Cu),Iu?.22:.08,.5,Iu?.85:1)),Sd.addPass(new hu);var[Cd,wd]=[od.x,od.y],Td=(xu.again%2?1:-1)*(Fu?3.4:2.4),Ed={light:1,camera:1,...xu.tweak};Lu.toneMappingExposure*=Ed.light;var Dd=e=>{let t=Au(e,-.4,wu*.9);od.x=Cd+ku(Td,-Td*.35,t)*Ed.camera,od.y=wd+ku(1.1,0,t)*Ed.camera,od.z=ku(30,24,t),sd();for(let t of Ru)t(e);for(let[t,n,r]of ud)t.position.x=n+e*r};window.draw=e=>{Dd(e),Sd.render()},sd(),window.solidParts=(()=>{let e=e=>{let t=new Uint8Array(e.buffer,e.byteOffset,e.byteLength),n=``;for(let e=0;e<t.length;e+=32768)n+=String.fromCharCode(...t.subarray(e,e+32768));return btoa(n)},t=e=>[e.r,e.g,e.b],n=e=>{let t=e?.image;if(!t)return null;let n=Object.assign(document.createElement(`canvas`),{width:t.width||t.naturalWidth,height:t.height||t.naturalHeight});return n.getContext(`2d`).drawImage(t,0,0),n.toDataURL(`image/png`).split(`,`)[1]},r=new Set,i=new Set,a=e=>({color:e.color?t(e.color):[1,1,1],basic:!!e.isMeshBasicMaterial,add:e.blending===2,rough:e.roughness??1,metal:e.metalness??0,coat:e.clearcoat??0,coatRough:e.clearcoatRoughness??0,glass:e.transmission??0,ior:e.ior??1.5,sheen:e.sheen??0,glow:e.emissive?t(e.emissive).map(t=>t*(e.emissiveIntensity??1)):[0,0,0],flat:!!e.flatShading,fog:e.fog!==!1,map:n(e.map),clear:!!e.transparent}),o=(t,n)=>{let r=t.attributes.position,i=new Float32Array(r.count*3);for(let e=0;e<r.count;e++){let t=r.getX(e),a=r.getZ(e);if(n!==null){let e=Ou((.6-a)/2.2);t+=Math.sin(n+a*1.6)*.34*e*e}i[e*3]=t,i[e*3+1]=r.getY(e),i[e*3+2]=a}let a=t.attributes.normal,o=t.attributes.uv;return{at:e(i),index:t.index?e(Uint32Array.from(t.index.array)):null,normal:a&&n===null?e(Float32Array.from(a.array)):null,uv:o?e(Float32Array.from(o.array)):null}};return{head:()=>({W:Su,H:Cu,night:Iu,wide:Fu,colours:Object.fromEntries([`sky`,`back`,`ground`,`main`,`accent`].map(e=>[e,t(Pu(X[e]))])),again:t(Uu(X.sky,Iu?1.6:1.05)),mid:t(Uu(X.back,Iu?1:.9)),low:t(Uu(X.ground,.6)),back:Q.background?.isTexture?{map:n(Q.background)}:{color:t(Q.background)},exposure:Lu.toneMappingExposure,env:Q.environmentIntensity,sun:{at:Ju.position.toArray(),color:t(Ju.color),power:Ju.intensity},rim:{at:Yu.position.toArray(),color:t(Yu.color),power:Yu.intensity},fog:Q.fog?{color:t(Q.fog.color),near:Q.fog.near,far:Q.fog.far}:null}),at:t=>{Dd(t),Q.updateMatrixWorld();let n={eye:[od.x,od.y,od.z],things:[],bodies:{},mats:{}};return Q.traverseVisible(t=>{if(!t.isMesh&&!t.isPoints)return;let s=t.material,c=s.userData?.b?s.userData.b.value:null,l=`${t.geometry.uuid}/${t.geometry.attributes.position.version}${c===null?``:`/${c}`}`;r.has(l)||(r.add(l),n.bodies[l]=o(t.geometry,c)),i.has(s.uuid)||(i.add(s.uuid),n.mats[s.uuid]=t.isReflector?{mirror:!0}:t.isPoints?{basic:!0,color:[1,1,1],points:s.size}:a(s)),n.things.push({id:t.uuid,body:l,mat:s.uuid,see:s.opacity??1,shadow:t.castShadow,m:e(new Float32Array(t.matrixWorld.elements)),many:t.isInstancedMesh?e(t.instanceMatrix.array):null})}),n},show:async(e,t)=>{let n=new Image;n.style.cssText=Lu.domElement.style.cssText;let r=n=>`${e}/f${String(Math.max(0,Math.round(n*t))).padStart(5,`0`)}.jpg`;window.draw=async e=>{n.src=r(e),await n.decode()},await window.draw(0),Lu.domElement.replaceWith(n)}}})()})();