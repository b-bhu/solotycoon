import { Buffer } from "buffer";
// @solana/web3.js expects a Node-style global Buffer; provide it before
// anything else loads.
(globalThis as { Buffer?: typeof Buffer }).Buffer = Buffer;

import { registerRootComponent } from "expo";

import App from "./App";

registerRootComponent(App);
