/**
 * Note: When using the Node.JS APIs, the config file
 * doesn't apply. Instead, pass options directly to the APIs.
 *
 * All configuration options: https://remotion.dev/docs/config
 */

import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);

// The board is rendered with @remotion/three (WebGL). Headless Chromium needs
// the ANGLE GL backend to create a WebGL context during rendering —
// see https://www.remotion.dev/docs/three
Config.setChromiumOpenGlRenderer("angle");
