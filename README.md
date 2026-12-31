# FrameForge AI

A free browser-based Python animation studio. FrameForge uses a small quantized Qwen coding model locally in a background browser worker to interpret prompts and generate scene-specific Python animation code. Pyodide validates and runs the Python, and FFmpeg WebAssembly exports MP4.

## Live site

https://yeoldmutantcarp.github.io/FrameForge-AI/

## Features

- Prompt-aware Python generation using Qwen2.5-Coder-0.5B-Instruct through Transformers.js.
- No API key, account, paid service, or hosted inference endpoint.
- Model files download from Hugging Face on first use and are cached by the browser where supported.
- AI generation runs in a background worker so model inference does not block the page UI.
- Editable Python, Pyodide validation, PPM frame rendering, and H.264 MP4 export.
- Landscape, vertical, and square formats; 5–30 second durations; configurable FPS and quality.

## How to use

1. Open the site in a modern desktop browser.
2. Enter a detailed prompt describing the subjects, setting, actions, camera movement, lighting, and style.
3. Select **Generate Python**. On first use, the browser downloads the quantized model files; generation can take a while on CPU/WASM.
4. Review the generated Python and select **Check Python**.
5. Select **Render MP4**, then download the result.

## Notes

- The model is a small coding model, not a full video-generation model. It writes Python code that draws and animates frames; it does not generate photorealistic footage.
- Complex prompts may need simplification or manual code edits.
- Python runtime and FFmpeg WebAssembly are loaded when needed.
- Rendering and model inference use the user's device and may take time. Lower resolution, FPS, and duration reduce workload.
- The prompt and generated code are processed in the browser; model files are fetched from Hugging Face.

## Technology

- [Transformers.js](https://huggingface.co/docs/transformers.js)
- [Qwen2.5-Coder-0.5B-Instruct ONNX](https://huggingface.co/onnx-community/Qwen2.5-Coder-0.5B-Instruct)
- [Pyodide](https://pyodide.org/)
- [FFmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm)

## License

FrameForge application code is MIT-licensed. Third-party libraries and model weights retain their own licences.
