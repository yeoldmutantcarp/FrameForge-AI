import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2";

const FAST_MODEL_ID = "onnx-community/Qwen2.5-Coder-0.5B-Instruct";
const GPU_MODEL_ID = "Maincode/Maincoder-1B-ONNX";
const $ = (id) => document.getElementById(id);
const ui = {
  prompt:$("prompt"), aspect:$("aspect"), quality:$("quality"), duration:$("duration"), fps:$("fps"),
  generate:$("generate"), demo:$("demo"), code:$("code"), validate:$("validate"), copy:$("copy-code"),
  render:$("render"), stop:$("stop"), canvas:$("preview"), placeholder:$("preview-placeholder"),
  console:$("console"), progress:$("progress-bar"), progressLabel:$("progress-label"),
  system:$("system-status"), codeState:$("code-state"), previewState:$("preview-state"), download:$("download")
};
let generator = null;
let pyodide = null;
let ffmpeg = null;
let currentVideoUrl = null;
let stopRequested = false;
let busy = false;

function log(message, type="normal") {
  const p = document.createElement("p");
  p.textContent = "[" + new Date().toLocaleTimeString() + "] " + message;
  if (type === "error") p.className = "log-error";
  if (type === "success") p.className = "log-success";
  if (type === "info") p.className = "log-info";
  ui.console.appendChild(p);
  ui.console.scrollTop = ui.console.scrollHeight;
}
function progress(value, label) {
  ui.progress.style.width = Math.max(0, Math.min(100, value)) + "%";
  if (label) ui.progressLabel.textContent = label;
}
function setBusy(value) {
  busy = value;
  ui.generate.disabled = value;
  ui.demo.disabled = value;
  ui.render.disabled = value || !ui.code.value.trim();
  ui.validate.disabled = value || !ui.code.value.trim();
  ui.stop.disabled = !value;
  ui.system.textContent = value ? "Working · please wait" : "Ready · Runs in your browser";
}
function settings() {
  const aspect = ui.aspect.value;
  const base = Number(ui.quality.value === "small" ? 160 : ui.quality.value === "large" ? 320 : 240);
  let width, height;
  if (aspect === "9:16") { width = Math.round(base * 9 / 16); height = base; }
  else if (aspect === "1:1") { width = base; height = base; }
  else { width = base; height = Math.round(base * 9 / 16); }
  width = Math.max(96, Math.round(width / 2) * 2);
  height = Math.max(96, Math.round(height / 2) * 2);
  return {width, height, fps:Number(ui.fps.value), duration:Number(ui.duration.value)};
}
function cleanCode(text) {
  let code = String(text || "").trim();
  code = code.replace(/^\s*```(?:python|py)?\s*/i, "").replace(/\s*```\s*$/i, "");
  const start = code.indexOf("import ");
  const defStart = code.indexOf("def ");
  const classStart = code.indexOf("class ");
  const starts = [start, defStart, classStart].filter(n => n >= 0);
  if (starts.length) code = code.slice(Math.min(...starts));
  return code.trim();
}
function updateCodeState() {
  const has = !!ui.code.value.trim();
  ui.codeState.textContent = has ? "PYTHON READY" : "NO CODE YET";
  ui.validate.disabled = !has || busy;
  ui.copy.disabled = !has;
  ui.render.disabled = !has || busy;
}
function setCode(code) {
  ui.code.value = code;
  updateCodeState();
}
function promptForPython(s) {
  return [
    "Create a complete, executable Python animation program for FrameForge AI.",
    "The user's video idea: " + ui.prompt.value.trim(),
    "Exact render settings: WIDTH = " + s.width + ", HEIGHT = " + s.height + ", FPS = " + s.fps + ", DURATION = " + s.duration + ".",
    "STRICT OUTPUT CONTRACT:",
    "1. Return ONLY Python source code. No Markdown fences, explanation, or prose.",
    "2. Use only Python standard-library modules, especially math and random. Do not use numpy, PIL, pygame, cv2, requests, or external packages.",
    "3. Define WIDTH = " + s.width + " and HEIGHT = " + s.height + " as integers.",
    "4. Define render_frame(t), where t is seconds, and return bytes in binary PPM format.",
    "5. PPM bytes must be exactly: b'P6\\n' + f'{WIDTH} {HEIGHT}\\n255\\n'.encode() + pixel_bytes.",
    "6. pixel_bytes must contain exactly WIDTH * HEIGHT * 3 RGB bytes, row-major, each channel an integer from 0 to 255.",
    "7. Build the pixel buffer with bytearray() and append exactly three channels per pixel. Clamp channel values with int(max(0,min(255,value))).",
    "8. Use int() for every range() argument and pixel coordinate. Do not unpack a single integer into multiple variables.",
    "9. Keep code compact, roughly 45-85 lines. No unfinished if/for/def blocks, no TODOs, no pass, no ellipses, no placeholder comments, no incomplete expressions.",
    "10. End with return header + bytes(pixels). Ensure render_frame works for any t between 0 and " + s.duration + ".",
    "11. Add visual detail and smooth motion using mathematical shapes, gradients, circles, stars, lighting, and simple composition. Avoid expensive libraries.",
    "12. Include a small amount of background variation so frames are not identical. Avoid huge nested helper functions.",
    "13. PERFORMANCE IS IMPORTANT: use simple math, avoid per-pixel square roots, trigonometry, and nested loops where possible; precompute values that do not change with t; keep the program efficient at up to 30 seconds.",
    "Before responding, mentally verify indentation, parentheses, integer range arguments, RGB channel count, and the final return statement.",
    "Use the exact requested dimensions. The code will be executed by Pyodide in a browser."
  ].join("\n");
}
async function loadGenerator() {
  if (generator) return generator;
  log("Loading Hugging Face Transformers.js…", "info");
  progress(4, "Loading AI library");
  env.allowRemoteModels = true;
  env.allowLocalModels = false;
  env.useBrowserCache = true;
  try { env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1; } catch {}
  // A navigator.gpu object can exist even when Chrome cannot obtain a usable GPU adapter.
  // Check the adapter itself before asking Transformers.js to initialise WebGPU.
  let webgpuAvailable = false;
  if (navigator.gpu && typeof navigator.gpu.requestAdapter === "function") {
    try {
      const adapter = await navigator.gpu.requestAdapter();
      webgpuAvailable = !!adapter;
    } catch (error) {
      log("WebGPU adapter check failed; using CPU/WASM instead: " + error.message, "info");
    }
  }
  if (webgpuAvailable) {
    try {
      log("A WebGPU adapter is available. Loading the stronger Maincoder-1B model…");
      generator = await pipeline("text-generation", GPU_MODEL_ID, {dtype:"q4", device:"webgpu"});
    } catch (error) {
      log("WebGPU initialisation failed; switching to CPU/WASM: " + error.message, "info");
      generator = null;
    }
  } else {
    log("No usable WebGPU adapter was found. Using CPU/WASM mode.", "info");
  }
  if (!generator) {
    log("Using the smaller Qwen coder model in CPU/WASM mode to avoid making generation even slower.", "info");
    generator = await pipeline("text-generation", FAST_MODEL_ID, {dtype:"q4", device:"wasm"});
  }
  log("Hugging Face code model is ready. It will be cached by this browser.", "success");
  return generator;
}
async function generateOnce(messages) {
  const model = await loadGenerator();
  const output = await model(messages, {max_new_tokens:700, do_sample:false, repetition_penalty:1.04});
  const result = output?.[0]?.generated_text;
  if (Array.isArray(result)) {
    const last = result[result.length - 1];
    return last?.content || last?.text || "";
  }
  if (typeof result === "string") return result;
  return output?.[0]?.generated_text?.content || "";
}
async function loadPyodideRuntime() {
  if (pyodide) return pyodide;
  log("Loading Python runtime (Pyodide)…", "info");
  progress(5, "Loading Python");
  if (!window.loadPyodide) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/pyodide/v0.28.2/full/pyodide.js";
      script.onload = resolve;
      script.onerror = () => reject(new Error("Could not load Pyodide."));
      document.head.appendChild(script);
    });
  }
  pyodide = await window.loadPyodide();
  log("Python runtime ready.", "success");
  return pyodide;
}
function asString(value) {
  if (typeof value === "string") return value;
  if (value && typeof value.toJs === "function") {
    const converted = value.toJs();
    if (typeof converted === "string") return converted;
  }
  if (value && typeof value.toString === "function") {
    const converted = value.toString();
    if (typeof converted === "string" && converted !== "[object Object]") return converted;
  }
  throw new Error("Python did not return a base64 string.");
}
async function getPythonFrame(py, time) {
  const expression = "import base64; base64.b64encode(render_frame(" + Number(time).toFixed(6) + ")).decode('ascii')";
  let encoded = await py.runPythonAsync(expression);
  let b64;
  try { b64 = asString(encoded); } finally { if (encoded && typeof encoded.destroy === "function") encoded.destroy(); }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i=0; i<binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
async function validatePython(code, announce=true) {
  const s = settings();
  const py = await loadPyodideRuntime();
  await py.runPythonAsync("globals().pop('render_frame', None)\nglobals().pop('WIDTH', None)\nglobals().pop('HEIGHT', None)");
  await py.runPythonAsync(code);
  const width = Number(await py.runPythonAsync("WIDTH"));
  const height = Number(await py.runPythonAsync("HEIGHT"));
  const callable = await py.runPythonAsync("callable(render_frame)");
  if (width !== s.width || height !== s.height) throw new Error("WIDTH/HEIGHT must match current settings (" + s.width + " × " + s.height + "). Regenerate after changing settings.");
  if (!callable) throw new Error("Your code must define render_frame(t).");
  const frame = await getPythonFrame(py, 0);
  const header = new TextEncoder().encode("P6\n" + s.width + " " + s.height + "\n255\n");
  if (frame.length !== header.length + s.width*s.height*3) throw new Error("render_frame() returned " + frame.length + " bytes; expected " + (header.length+s.width*s.height*3) + " bytes.");
  for (let i=0;i<header.length;i++) if (frame[i] !== header[i]) throw new Error("Invalid PPM header. Return P6, dimensions, and 255 exactly as specified.");
  if (announce) log("Python passed validation. Frame dimensions and RGB byte count are correct.", "success");
  return {py, frame, headerLength:header.length};
}
function showFrame(frame, width, height, headerLength) {
  const ctx = ui.canvas.getContext("2d", {alpha:false});
  ui.canvas.width = width; ui.canvas.height = height;
  const image = ctx.createImageData(width,height);
  const src = frame.subarray(headerLength);
  for (let i=0,j=0;i<src.length;i+=3,j+=4) {
    image.data[j]=src[i]; image.data[j+1]=src[i+1]; image.data[j+2]=src[i+2]; image.data[j+3]=255;
  }
  ctx.putImageData(image,0,0);
  ui.placeholder.classList.add("hidden");
  ui.previewState.textContent = "FRAME PREVIEW";
}
async function generatePython() {
  const s = settings();
  if (!ui.prompt.value.trim()) return log("Please describe the video first.", "error");
  setBusy(true); progress(1,"Starting AI"); log("Starting Python generation…");
  try {
    const system = "You are a senior Python animation engineer. Return complete, runnable Python source only. Follow the user's PPM contract exactly. Never truncate code. Never use markdown.";
    const request = promptForPython(s);
    let code = "";
    let lastError = "";
    for (let attempt=1; attempt<=2; attempt++) {
      log("AI generation attempt " + attempt + " of 2…", "info");
      progress(8 + attempt*9, "Generating Python");
      const messages = attempt === 1
        ? [{role:"system",content:system},{role:"user",content:request}]
        : [{role:"system",content:system},{role:"user",content:request},{role:"assistant",content:code},{role:"user",content:"The previous program failed validation with this error: " + lastError + "\nRewrite the ENTIRE program from the beginning. Return only complete Python source. Do not explain. Preserve the exact WIDTH, HEIGHT and PPM contract."}];
      code = cleanCode(await generateOnce(messages));
      if (!code || code.length < 100) { lastError = "The model returned too little Python code."; continue; }
      setCode(code);
      try {
        await validatePython(code,false);
        log("Python generated and validated successfully.", "success");
        ui.codeState.textContent = "VALIDATED";
        progress(100,"Python ready");
        return;
      } catch (error) {
        lastError = error.message;
        log("Validation attempt " + attempt + " failed: " + lastError, "error");
      }
    }
    throw new Error("The model could not produce valid code after 2 attempts. Last error: " + lastError);
  } catch (error) {
    log(error.message || String(error), "error");
    progress(0,"Generation failed");
  } finally {
    setBusy(false);
    updateCodeState();
  }
}
function demoCode() {
  const s = settings();
  return `import math
import random

WIDTH = ${s.width}
HEIGHT = ${s.height}
DURATION = ${s.duration}

def render_frame(t):
    pixels = bytearray()
    header = f"P6\n{WIDTH} {HEIGHT}\n255\n".encode("ascii")
    cx = WIDTH * 0.5
    cy = HEIGHT * 0.48
    radius = min(WIDTH, HEIGHT) * 0.27
    for y in range(HEIGHT):
        for x in range(WIDTH):
            nx = (x - cx) / radius
            ny = (y - cy) / radius
            dist = math.sqrt(nx * nx + ny * ny)
            glow = max(0.0, 1.0 - dist * 0.35)
            r = int(3 + 7 * glow)
            g = int(5 + 12 * glow)
            b = int(18 + 32 * glow)
            if dist < 1.0:
                z = math.sqrt(max(0.0, 1.0 - dist * dist))
                light = max(0.0, (-nx * 0.55 - ny * 0.45 + z * 0.72))
                wave = 0.5 + 0.5 * math.sin(math.atan2(ny, nx) * 5 + t * 1.2)
                r = int(8 + 20 * light + 10 * wave)
                g = int(35 + 85 * light + 20 * wave)
                b = int(100 + 120 * light)
            for k in range(3):
                twinkle = 0
                if ((x * 17 + y * 31) % 997) < 3:
                    twinkle = int(40 + 40 * (0.5 + 0.5 * math.sin(t * 3 + x)))
                if k == 0:
                    pixels.append(min(255, r + twinkle))
                elif k == 1:
                    pixels.append(min(255, g + twinkle))
                else:
                    pixels.append(min(255, b + twinkle))
    return header + bytes(pixels)
`;
}
async function loadFFmpegLibrary() {
  if (window.FFmpegWASM) return;
  const base = "https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/umd";
  log("Preparing FFmpeg browser worker…", "info");
  const [mainResponse, workerResponse] = await Promise.all([
    fetch(base + "/ffmpeg.js"),
    fetch(base + "/814.ffmpeg.js")
  ]);
  if (!mainResponse.ok || !workerResponse.ok) throw new Error("Could not download the FFmpeg browser library.");
  const mainTextOriginal = await mainResponse.text();
  const workerText = await workerResponse.text();
  const workerBlobURL = URL.createObjectURL(new Blob([workerText], {type:"text/javascript"}));
  let mainText = mainTextOriginal.replace(
    "new URL(e.p+e.u(814),e.b)",
    'new URL("' + workerBlobURL + '",e.b)'
  );
  if (mainText === mainTextOriginal) {
    mainText = mainTextOriginal.replace(
      /new URL\(e\.p\+e\.u\(814\),e\.b\)/g,
      'new URL("' + workerBlobURL + '",e.b)'
    );
  }
  if (mainText === mainTextOriginal) throw new Error("Could not patch the FFmpeg worker URL for GitHub Pages.");
  const mainBlobURL = URL.createObjectURL(new Blob([mainText], {type:"text/javascript"}));
  await new Promise((resolve,reject) => {
    const script = document.createElement("script");
    script.src = mainBlobURL;
    script.onload = resolve;
    script.onerror = () => reject(new Error("Could not initialise FFmpeg."));
    document.head.appendChild(script);
  });
  if (!window.FFmpegWASM?.FFmpeg) throw new Error("FFmpeg library loaded without its FFmpeg class.");
}
async function blobURLFrom(url, type) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not download encoder asset: " + url);
  const blob = await response.blob();
  return URL.createObjectURL(new Blob([blob], {type}));
}
async function loadFFmpeg() {
  if (ffmpeg) return ffmpeg;
  await loadFFmpegLibrary();
  log("Loading FFmpeg WebAssembly core…", "info");
  progress(4,"Loading MP4 encoder");
  const coreBase = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd";
  const coreURL = await blobURLFrom(coreBase + "/ffmpeg-core.js","text/javascript");
  const wasmURL = await blobURLFrom(coreBase + "/ffmpeg-core.wasm","application/wasm");
  ffmpeg = new window.FFmpegWASM.FFmpeg();
  await ffmpeg.load({coreURL,wasmURL});
  log("MP4 encoder ready.", "success");
  return ffmpeg;
}
async function renderVideo() {
  if (!ui.code.value.trim()) return;
  setBusy(true); stopRequested = false; ui.stop.disabled = false;
  ui.download.classList.add("hidden");
  if (currentVideoUrl) { URL.revokeObjectURL(currentVideoUrl); currentVideoUrl = null; }
  const s = settings();
  try {
    log("Checking generated Python…");
    progress(2,"Validating Python");
    const validated = await validatePython(ui.code.value);
    const encoder = await loadFFmpeg();
    const total = s.fps * s.duration;
    for (let i=0;i<total;i++) {
      if (stopRequested) throw new Error("Render stopped.");
      const t = i / s.fps;
      const frame = i === 0 ? validated.frame : await getPythonFrame(validated.py,t);
      if (frame.length !== validated.headerLength + s.width*s.height*3) throw new Error("Frame " + i + " has an incorrect byte count.");
      const filename = "/frame_" + String(i).padStart(5,"0") + ".ppm";
      await encoder.writeFile(filename,frame);
      progress(15 + Math.round((i+1)/total*65),"Rendering frame " + (i+1) + " / " + total);
      await new Promise(resolve => setTimeout(resolve,0));
      if (i === 0) showFrame(frame,s.width,s.height,validated.headerLength);
    }
    if (stopRequested) throw new Error("Render stopped.");
    log("Encoding compressed H.264 MP4 (balanced speed and file size)…", "info");
    progress(84,"Encoding MP4");
    const exitCode = await encoder.exec([
      "-framerate",String(s.fps),"-i","/frame_%05d.ppm",
      "-frames:v",String(total),"-c:v","libx264","-preset","veryfast",
      "-crf","25","-threads","2","-pix_fmt","yuv420p","-movflags","+faststart","/frameforge.mp4"
    ]);
    if (exitCode !== 0) throw new Error("FFmpeg exited with code " + exitCode);
    const data = await encoder.readFile("/frameforge.mp4");
    currentVideoUrl = URL.createObjectURL(new Blob([data.buffer],{type:"video/mp4"}));
    const video = document.createElement("video");
    video.src = currentVideoUrl; video.controls = true; video.playsInline = true;
    video.style.maxWidth = "100%"; video.style.maxHeight = "100%";
    ui.canvas.replaceWith(video); video.id = "preview";
    ui.download.href = currentVideoUrl;
    ui.download.classList.remove("hidden");
    progress(100,"MP4 created successfully");
    ui.previewState.textContent = "MP4 READY";
    log("MP4 created successfully (" + (data.byteLength/1024/1024).toFixed(2) + " MB).", "success");
  } catch (error) {
    log(error.message || String(error), "error");
    progress(0,"Render failed");
  } finally {
    setBusy(false); updateCodeState(); ui.stop.disabled = true;
  }
}
function restoreCanvas() {
  let canvas = $("preview");
  if (canvas.tagName.toLowerCase() !== "canvas") {
    const replacement = document.createElement("canvas");
    replacement.id = "preview"; replacement.width = 320; replacement.height = 180;
    canvas.replaceWith(replacement); ui.canvas = replacement;
    ui.placeholder.classList.remove("hidden");
  }
}
ui.generate.addEventListener("click",generatePython);
ui.demo.addEventListener("click",async()=>{
  restoreCanvas(); setCode(demoCode()); log("Working example loaded. Click Check Python or Render MP4.", "success");
  ui.previewState.textContent = "READY TO RENDER"; progress(0,"Example loaded");
});
ui.validate.addEventListener("click",async()=>{
  setBusy(true);
  try { restoreCanvas(); await validatePython(ui.code.value); ui.codeState.textContent="VALIDATED"; }
  catch(error){log(error.message||String(error),"error");ui.codeState.textContent="CHECK FAILED";}
  finally{setBusy(false);updateCodeState();}
});
ui.render.addEventListener("click",()=>{restoreCanvas();renderVideo();});
ui.stop.addEventListener("click",()=>{stopRequested=true;log("Stop requested. The current frame will finish first.","info");});
ui.copy.addEventListener("click",async()=>{
  try{await navigator.clipboard.writeText(ui.code.value);log("Python code copied to clipboard.","success");}
  catch{ui.code.select();log("Select the code and copy it manually.","info");}
});
ui.code.addEventListener("input",updateCodeState);
ui.quality.addEventListener("change",()=>{if(ui.code.value.trim())log("Render settings changed. Generate or load code again so dimensions match.","info");});
ui.aspect.addEventListener("change",()=>{if(ui.code.value.trim())log("Render settings changed. Generate or load code again so dimensions match.","info");});
restoreCanvas();
updateCodeState();
log("FrameForge AI initialised. Load the working example or generate Python with Hugging Face.", "success");
