# FrameForge AI

FrameForge AI is a free, browser-based Python animation studio. Describe an idea, create a lightweight Python animation starter, validate it with Pyodide, and render it to an MP4 using FFmpeg WebAssembly.

## Live site

https://yeoldmutantcarp.github.io/FrameForge-AI/

## Features

- Instant, local Python starter generation — no model download, API key, account, or paid service.
- Editable Python source code.
- Python execution and validation using Pyodide.
- Frame-by-frame PPM rendering and H.264 MP4 encoding using FFmpeg WebAssembly.
- Landscape, vertical Shorts, and square formats.
- Video lengths from 5 to 30 seconds.
- Configurable frame rate and render quality.
- MP4 preview and download.
- Static GitHub Pages hosting; prompts and generated code are processed in the browser.

## Important generation note

The current **Generate Python** feature creates a procedural starter animation locally. It uses simple prompt keywords to choose a colour palette; it is not a hosted generative-AI model and does not yet create a fully custom scene from every prompt. You can edit the generated Python to build a more specific animation.

## How to use

1. Open the live site in a modern desktop browser.
2. Enter a video idea and choose its format, quality, length, and frame rate.
3. Select **Generate Python** or **Load working example**.
4. Select **Check Python** to validate the animation.
5. Select **Render MP4** and wait for the browser-based render and encoding steps to finish.
6. Preview and download the MP4.

## Runtime and performance

- The first Python check or render loads Pyodide from its CDN.
- The first MP4 render loads FFmpeg WebAssembly from jsDelivr.
- Rendering is performed on the user's device. Higher resolution, longer duration, and higher frame rate require more processing time and memory.
- FFmpeg transfers each input frame to its worker. FrameForge gives FFmpeg an independent copy so that the original preview/Python frame buffer is not detached.
- Closing or refreshing the tab interrupts the current render.

## Technology

- [Pyodide](https://pyodide.org/)
- [FFmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm)

## License

The FrameForge AI application code is provided under the MIT License. Third-party runtime libraries retain their own licences and terms.
