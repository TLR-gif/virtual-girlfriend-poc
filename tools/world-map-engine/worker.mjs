import {createWorld} from './engine.mjs';
self.onmessage=({data})=>{try{self.postMessage({world:createWorld(data.seed)})}catch(e){self.postMessage({error:e.message})}};
