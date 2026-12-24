import { Injectable } from "@nestjs/common";
import type { IEditorService } from "../../interfaces/editor.service.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresEditorService implements IEditorService {
    create(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "EditorService.create")
        );
    }

    getByReference(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "EditorService.getByReference")
        );
    }

    updateByReference(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "EditorService.updateByReference"
            )
        );
    }
}
