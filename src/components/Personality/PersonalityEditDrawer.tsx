import React, { useEffect, useState } from "react";
import { Button, Drawer, Grid, TextField, Typography } from "@mui/material";
import { useTranslation } from "next-i18next";
import personalityApi, { StoredPersonality } from "../../api/personality";
import Loading from "../Loading";

interface Props {
    personalityId: string;
    open: boolean;
    onClose: () => void;
}

const EMPTY_FORM = { name: "", description: "", wikidata: "" };

// Accepts what people paste: "q42", "Q42" or an item URL. Null when the text
// is not a Wikidata item.
const parseWikidataId = (input: string): string | null => {
    const match = input
        .trim()
        .match(
            /^(?:https?:\/\/(?:www\.|m\.)?wikidata\.org\/(?:wiki|entity)\/)?(q\d+)(?:[?#].*)?$/i
        );
    return match ? match[1].toUpperCase() : null;
};

const PersonalityEditDrawer = ({ personalityId, open, onClose }: Props) => {
    const { t } = useTranslation();
    const [stored, setStored] = useState<StoredPersonality | null>(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [saving, setSaving] = useState(false);
    const [loadFailed, setLoadFailed] = useState(false);
    const [saveReason, setSaveReason] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        setStored(null);
        setForm(EMPTY_FORM);
        setLoadFailed(false);
        setSaveReason(null);
        personalityApi
            .getStoredPersonality(personalityId)
            .then((data) => {
                if (cancelled) return;
                setStored(data);
                setForm({
                    name: data.name,
                    description: data.description,
                    wikidata: data.wikidata ?? "",
                });
            })
            .catch(() => {
                if (!cancelled) setLoadFailed(true);
            });
        return () => {
            cancelled = true;
        };
    }, [open, personalityId]);

    const fieldHint = (field: "name" | "description") =>
        stored?.wikidataProvides?.[field]
            ? t("personality:editHintWikidataProvides")
            : t("personality:editHintShown");

    const wikidataRemoved = !!stored?.wikidata && form.wikidata === "";
    const wikidataInvalid =
        form.wikidata !== "" && !parseWikidataId(form.wikidata);
    const canSave =
        !!stored &&
        !saving &&
        form.name.trim() !== "" &&
        form.description.trim() !== "" &&
        !wikidataRemoved &&
        !wikidataInvalid;

    const save = async () => {
        if (!canSave) return;
        const body: { name?: string; description?: string; wikidata?: string } =
            {};
        if (form.name !== stored.name) body.name = form.name;
        if (form.description !== stored.description) {
            body.description = form.description;
        }
        if (form.wikidata && form.wikidata !== (stored.wikidata ?? "")) {
            body.wikidata = form.wikidata;
        }
        if (Object.keys(body).length === 0) return onClose();
        setSaving(true);
        setSaveReason(null);
        try {
            await personalityApi.updatePersonality(personalityId, body, t);
            window.location.reload();
        } catch (err) {
            setSaveReason(err?.response?.data?.message?.reason ?? null);
            setSaving(false);
        }
    };

    return (
        <Drawer
            anchor="right"
            open={open}
            onClose={onClose}
            PaperProps={{
                role: "dialog",
                "aria-labelledby": "personality-edit-title",
            }}
        >
            <Grid
                container
                direction="column"
                gap={2}
                sx={{ width: 420, maxWidth: "100vw", p: 3 }}
            >
                <Typography variant="h6" id="personality-edit-title">
                    {t("personality:editTitle")}
                </Typography>
                {!stored && !loadFailed && <Loading />}
                {loadFailed && (
                    <Typography
                        variant="body2"
                        color="error"
                        data-cy="personalityEditLoadError"
                    >
                        {t("personality:editLoadError")}
                    </Typography>
                )}
                {stored && (
                    <Typography
                        data-cy="personalityEditWikidataStatus"
                        variant="body2"
                    >
                        {t(
                            `personality:wikidataStatus_${stored.wikidataStatus}`
                        )}
                    </Typography>
                )}
                <TextField
                    label={t("personality:editName")}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    helperText={fieldHint("name")}
                    autoFocus
                    inputProps={{
                        maxLength: 200,
                        "data-cy": "personalityEditName",
                    }}
                />
                <TextField
                    label={t("personality:editDescription")}
                    value={form.description}
                    onChange={(e) =>
                        setForm({ ...form, description: e.target.value })
                    }
                    helperText={fieldHint("description")}
                    multiline
                    minRows={3}
                    inputProps={{
                        maxLength: 1000,
                        "data-cy": "personalityEditDescription",
                    }}
                />
                <TextField
                    label={t("personality:editWikidata")}
                    value={form.wikidata}
                    onChange={(e) => {
                        setSaveReason(null);
                        setForm({
                            ...form,
                            wikidata:
                                parseWikidataId(e.target.value) ??
                                e.target.value.trim(),
                        });
                    }}
                    error={wikidataRemoved || wikidataInvalid || !!saveReason}
                    helperText={
                        wikidataRemoved
                            ? t("personality:editWikidataCannotRemove")
                            : wikidataInvalid
                            ? t("personality:editWikidataInvalid")
                            : saveReason
                            ? t(`personality:editError_${saveReason}`, {
                                  defaultValue: t("personality:editError"),
                              })
                            : t("personality:editWikidataHint")
                    }
                    inputProps={{ "data-cy": "personalityEditWikidata" }}
                />
                <Grid container gap={1} justifyContent="flex-end">
                    <Button onClick={onClose}>
                        {t("personality:editCancel")}
                    </Button>
                    <Button
                        variant="contained"
                        onClick={save}
                        disabled={!canSave}
                        data-cy="personalityEditSave"
                    >
                        {t("personality:editSave")}
                    </Button>
                </Grid>
            </Grid>
        </Drawer>
    );
};

export default PersonalityEditDrawer;
