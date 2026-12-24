/** Backend-neutral surface of the editor service (foundation doc §4.1). */
export type IEditorService = {
    create(reference: string): Promise<any>;
    getByReference(reference: string): Promise<any>;
    updateByReference(
        reference: string,
        editorContentObject: any
    ): Promise<any>;
};
