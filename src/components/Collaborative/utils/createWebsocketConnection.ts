import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";

const POLICY_VIOLATION = 1008;

export function createWebsocketConnection(hash: string, websocketUrl: string) {
    const ydoc = new Y.Doc();

    const provider = new WebsocketProvider(websocketUrl, "", ydoc, {
        params: { claimTask: hash },
        disableBc: true,
    });
    // The server refused this session: asking again would not change that
    provider.on("connection-close", (event: CloseEvent | null) => {
        if (event?.code === POLICY_VIOLATION) provider.disconnect();
    });
    return provider;
}
