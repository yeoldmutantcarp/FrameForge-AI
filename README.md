# FrameForge AI

FrameForge AI is a browser-based Python animation studio. Describe a scene, generate Python with a small code model hosted on Hugging Face, validate the Python in Pyodide, and render an H.264 MP4 with FFmpeg WebAssembly.

## Live site

After enabling GitHub Pages, the site will be available at:

`https://yeoldmutantcarp.github.io/FrameForge-AI/`

## Features

- Prompt-to-Python generation using **onnx-community/Qwen2.5-Coder-0.5B-Instruct** through Transformers.js.
- No Hugging Face token or API key is required: the quantized model runs in the browser and is cached by the browser after its first download.
- Optional WebGPU acceleration, with a WebAssembly fallback.
- Python execution and validation using Pyodide.
- Frame-by-frame PPM rendering and MP4 encoding using FFmpeg WebAssembly.
- Editable generated Python, a working example, console output, and MP4 download.
- Static GitHub Pages hosting; no paid backend or server is required.

## First use

1. Open the GitHub Pages site in a modern desktop browser.
2. Enter a video prompt and choose the aspect ratio, resolution, duration, and frame rate.
3. Select **Generate Python**. The first generation downloads the model files from Hugging Face; this can take a while and requires a reasonably fast connection.
4. Review or edit the generated Python.
5. Select **Check Python**, then **Render MP4**.
6. Download the resulting MP4.

You can select **Load working example** to test Python rendering and MP4 export without waiting for the AI model.

## Important notes

- The model is small enough for browser use, but it is not a frontier-sized coding model. Complex prompts may need simpler wording or manual code edits.
- The model files are large and are downloaded from Hugging Face on first use. They are cached by the browser where supported.
- WebGPU availability and performance depend on the browser and graphics hardware. The app falls back to WASM when WebGPU loading fails.
- Rendering runs on the user's device. Higher resolution, longer duration, and higher FPS require more memory and processing time.
- The app is static and does not upload prompts or generated Python to a FrameForge server.
- Third-party runtime libraries and model weights are served by their respective CDNs and Hugging Face repositories.

## Technology

- [Hugging Face Transformers.js](https://huggingface.co/docs/transformers.js)
- [Qwen2.5-Coder-0.5B-Instruct (ONNX)](https://huggingface.co/onnx-community/Qwen2.5-Coder-0.5B-Instruct)
- [Pyodide](https://pyodide.org/)
- [FFmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm)

## License

The FrameForge AI application code is provided under the MIT License. The Hugging Face model and third-party dependencies retain their own licenses and terms.
