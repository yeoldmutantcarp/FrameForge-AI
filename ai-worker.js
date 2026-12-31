import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2";

const MODEL_ID = "onnx-community/Qwen2.5-Coder-0.5B-Instruct";
let generator = null;
let loading = null;

function send(id, type, extra={}) {
  self.postMessage({id,type,...extra});
}

async function loadModel(id) {
  if (generator) return generator;
  if (loading) return loading;
  loading = (async () => {
    send(id,"progress",{message:"Loading Transformers.js inside background worker…",progress:3,label:"Loading AI library"});
    env.allowRemoteModels = true;
    env.allowLocalModels = false;
    env.useBrowserCache = true;
    try { env.backends.onnx.wasm.numThreads = 1; } catch {}
    send(id,"progress",{message:"Downloading/loading Qwen2.5-Coder 0.5B (first load can take several minutes)…",progress:8,label:"Loading coding model"});
    generator = await pipeline("text-generation",MODEL_ID,{dtype:"q4",device:"wasm",progress_callback:(p)=>{
      if (p && p.status) {
        const name = p.file || p.name || "model files";
        const percent = Number.isFinite(p.progress) ? Math.round(p.progress) : 0;
        send(id,"progress",{message:"Model download: "+name+(percent ? " ("+percent+"%)" : ""),progress:Math.max(8,Math.min(35,8+Math.round(percent*.27))),label:"Downloading AI model"});
      }
    }});
    send(id,"progress",{message:"AI model loaded and cached in this browser.",progress:42,label:"AI model ready"});
    return generator;
  })();
  try { return await loading; } finally { loading = null; }
}

self.onmessage = async (event) => {
  const {type,id,messages} = event.data || {};
  if (type !== "generate") return;
  try {
    const model = await loadModel(id);
    send(id,"progress",{message:"Generating Python in the background…",progress:55,label:"Writing Python"});
    const output = await model(messages,{max_new_tokens:480,do_sample:false,repetition_penalty:1.04});
    const result = output?.[0]?.generated_text;
    let text = "";
    if (Array.isArray(result)) {
      const last = result[result.length-1];
      text = last?.content || last?.text || "";
    } else if (typeof result === "string") {
      text = result;
    } else {
      text = result?.content || "";
    }
    if (!text) throw new Error("The model returned an empty response.");
    send(id,"result",{text});
  } catch (error) {
    send(id,"error",{message:error?.message || String(error)});
  }
};
