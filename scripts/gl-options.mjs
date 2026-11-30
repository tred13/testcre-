// Which Chromium to render with.
//
// Remotion's default browser is chrome-headless-shell, the extracted old
// headless mode: it has no GPU process, so every WebGL context it opens is
// SwiftShader. The GPU drivers (EGL/Vulkan) are only reachable from the full
// Chrome-for-Testing binary in --headless=new mode. Rendering a GPU context
// therefore needs both the other binary and hardware flags.
//
//   RENDER_GL           swangle (default) | angle-egl | vulkan | angle | swiftshader
//   RENDER_CHROME_MODE  overrides the mode picked below
export function glSettings(env = process.env) {
  const gl = env.RENDER_GL || "swangle";
  const software = gl === "swangle" || gl === "swiftshader";
  const chromeMode =
    env.RENDER_CHROME_MODE || (software ? "headless-shell" : "chrome-for-testing");
  // Headless Chrome forces software rendering unless told otherwise, and the
  // driver list on a Colab GPU is blocklisted by default.
  const flags = software ? {} : { "enable-gpu": true, "ignore-gpu-blocklist": true };
  return { gl, chromeMode, flags };
}
