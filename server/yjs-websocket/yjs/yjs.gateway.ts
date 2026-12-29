import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
    OnGatewayConnection,
    WebSocketGateway,
    WebSocketServer,
} from "@nestjs/websockets";
import axios from "axios";
import type { Request } from "express";
import { Server, WebSocket } from "ws";
import { setupWSConnection } from "y-websocket/bin/utils";
import * as url from "url";
import * as querystring from "querystring";
import { dataHash } from "../../../lib/schemas";
import { toError } from "../../util/error-handling";

const ACCESS_TIMEOUT_MS = 5000;
const POLICY_VIOLATION = 1008;

@WebSocketGateway()
export class YjsGateway implements OnGatewayConnection {
    private readonly logger = new Logger(YjsGateway.name);

    @WebSocketServer()
    server: Server;

    constructor(private readonly configService: ConfigService) {}

    // @TODO - This should be replaced with a database
    async handleConnection(
        connection: WebSocket,
        request: Request
    ): Promise<void> {
        const parsedUrl = url.parse(request.url!);
        const parsedQs = querystring.parse(parsedUrl.query ?? "");
        const document = dataHash.safeParse(parsedQs.claimTask);

        // The first message of the editor waits until the document is open
        connection.pause();
        const allowed =
            document.success &&
            (await this.mayEdit(document.data, request.headers.cookie));
        connection.resume();

        if (!allowed) {
            connection.close(POLICY_VIOLATION);
            return;
        }
        if (connection.readyState !== WebSocket.OPEN) return;

        // Check if the room already has a Yjs document, if not, create a new one
        setupWSConnection(connection as any, request, {
            docName: document.data,
        });
    }

    /** The main application knows the sessions and the people of each task. */
    private async mayEdit(hash: string, cookie?: string): Promise<boolean> {
        const apiUrl = this.configService.get<string>("api_url");
        if (!apiUrl || !cookie) return false;
        try {
            const { data } = await axios.get(
                `${apiUrl}/api/reviewtask/edit-access/${hash}`,
                {
                    headers: { cookie },
                    timeout: ACCESS_TIMEOUT_MS,
                    maxRedirects: 0,
                }
            );
            return data?.allowed === true;
        } catch (error) {
            this.logger.warn(
                `No edit access to ${hash}: ${toError(error).message}`
            );
            return false;
        }
    }
}
