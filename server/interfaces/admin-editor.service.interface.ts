import type { ClaimEditCommitRequestDto } from "../claim/admin-editor/dto/claim-edit-commit-request.dto";

/** Backend-neutral surface of the admin-editor service (foundation doc §4.1). */
export type IAdminEditorService = {
    view(claimId: string): Promise<any>;
    commit(claimId: string, payload: ClaimEditCommitRequestDto): Promise<any>;
};
