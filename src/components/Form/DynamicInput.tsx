import React, { Suspense, lazy, useContext } from "react";

import ClaimReviewSelect from "./ClaimReviewSelect";
import InputTextList from "../InputTextList";
import Loading from "../Loading";
import AletheiaTextArea from "../AletheiaTextArea";
import FetchInput from "./FetchInput";
import { useTranslation } from "next-i18next";
import { VisualEditorContext } from "../Collaborative/VisualEditorProvider";
import AletheiaInput from "../AletheiaInput";
import DatePickerInput from "./DatePickerInput";
import { Checkbox, FormControlLabel } from "@mui/material";
import colors from "../../styles/colors";
import ReportTypeSelect from "../VerificationRequest/verificationRequestForms/formInputs/ReportTypeSelect";
import ImpactAreaSelect from "../VerificationRequest/verificationRequestForms/formInputs/ImpactAreaSelect";
import TopicSelect from "../topics/TopicSelect";
import InputExtraSourcesList from "../VerificationRequest/verificationRequestForms/formInputs/InputExtraSourcesList";
import { Topic } from "../../types/Topic";
import { SourceType } from "../../types/Source";
import ImageUpload, { UploadFile } from "../ImageUpload";
import ParticipantsInput from "../Event/Participants/ParticipantsInput";
import { ParticipantDraft } from "../Event/Participants/participantDrafts";

const VisualEditor = lazy(() => import("../Collaborative/VisualEditor"));

export type UnifiedDefaultValue =
    | Topic
    | SourceType[]
    | UploadFile[]
    | ParticipantDraft[]
    | string;

interface DynamicInputProps {
    fieldName: string;
    type: string;
    placeholder: string;
    value: UnifiedDefaultValue;
    onChange: any;
    addInputLabel: string;
    defaultValue: UnifiedDefaultValue;
    "data-cy": string;
    extraProps: any;
    disabledFuture: boolean;
    disabled?: boolean;
    hasError?: boolean;
}

const DynamicInput = (props: DynamicInputProps) => {
    const { isFetchingEditor } = useContext(VisualEditorContext);

    const { t } = useTranslation();
    switch (props.type) {
        case "textArea":
            return (
                <AletheiaTextArea
                    multiline
                    placeholder={t(props.placeholder)}
                    onChange={(value) => props.onChange(value)}
                    defaultValue={props.defaultValue}
                    data-cy={props["data-cy"]}
                    white="true"
                />
            );
        case "inputSearch":
            return (
                <FetchInput
                    fieldName={props.fieldName}
                    placeholder={t(props.placeholder)}
                    onChange={props.onChange}
                    dataCy={props["data-cy"]}
                    dataLoader={props.extraProps.dataLoader}
                    value={props.value}
                    isMultiple={props.extraProps.isMultiple}
                    preloadedOptions={props.extraProps.preloadedOptions}
                />
            );
        case "text":
            return (
                <AletheiaInput
                    placeholder={t(props.placeholder)}
                    onChange={(value) => props.onChange(value)}
                    defaultValue={props.defaultValue}
                    data-cy={props["data-cy"]}
                    white="true"
                    disabled={props.disabled}
                    style={{
                        backgroundColor: props.disabled
                            ? colors.lightNeutral
                            : colors.white,
                    }}
                />
            );
        case "textList":
            return (
                <InputTextList
                    fieldName={props.fieldName}
                    placeholder={t(props.placeholder)}
                    onChange={(value) => props.onChange(value)}
                    addInputLabel={t(props.addInputLabel)}
                    defaultValue={props.defaultValue}
                    dataCy={props["data-cy"]}
                    white="true"
                />
            );
        case "sourceList":
            return (
                <InputExtraSourcesList
                    defaultSources={props.defaultValue}
                    onChange={(value) => props.onChange(value)}
                    disabled={props.disabled}
                    placeholder={props.placeholder}
                    dataCy={props["data-cy"]}
                />
            );
        case "select":
            return (
                <ClaimReviewSelect
                    type="select"
                    onChange={(value) => props.onChange(value)}
                    defaultValue={props.defaultValue}
                    placeholder={t(props.placeholder)}
                    disabled={props.disabled}
                    ignoreEditorReadonly={
                        props.extraProps?.ignoreEditorReadonly
                    }
                    error={props.hasError}
                />
            );
        case "selectReportType":
            return (
                <ReportTypeSelect
                    defaultValue={props.defaultValue}
                    onChange={(value) => props.onChange(value)}
                    placeholder={t(props.placeholder)}
                    isDisabled={props.disabled}
                    dataCy={props["data-cy"]}
                />
            );
        case "selectTopic":
            return (
                <TopicSelect
                    defaultValue={props.defaultValue}
                    onChange={(value) => props.onChange(value)}
                    placeholder={t(props.placeholder)}
                    isDisabled={props.disabled}
                    dataCy={props["data-cy"]}
                />
            );
        case "selectImpactArea":
            return (
                <ImpactAreaSelect
                    defaultValue={props.defaultValue}
                    onChange={(value) => props.onChange(value)}
                    placeholder={t(props.placeholder)}
                    isDisabled={props.disabled}
                    dataCy={props["data-cy"]}
                />
            );
        case "participantsList":
            return (
                <ParticipantsInput
                    defaultValue={props.defaultValue as ParticipantDraft[]}
                    onChange={(value) => props.onChange(value)}
                    disabled={props.disabled}
                    dataCy={props["data-cy"]}
                />
            );
        case "imageUpload":
            return (
                <ImageUpload
                    onChange={(value) => props.onChange(value)}
                    defaultFileList={props.defaultValue}
                />
            );
        case "textbox":
            return (
                <FormControlLabel
                    control={
                        <Checkbox
                            data-cy={props["data-cy"]}
                            defaultChecked={!!props.defaultValue}
                            onChange={(value) => props.onChange(value)}
                            checked={!!props.value}
                        />
                    }
                    label={t(`claimReviewForm:${props.fieldName}`)}
                />
            );
        case "visualEditor":
            if (isFetchingEditor) {
                return <Loading />;
            } else {
                return (
                    <Suspense fallback={<Loading />}>
                        <VisualEditor
                            onContentChange={({ doc }, reviewTaskType) => {
                                doc.attrs = { reviewTaskType };
                                props.onChange(doc);
                            }}
                        />
                    </Suspense>
                );
            }
        case "date":
            return (
                <DatePickerInput
                    defaultValue={props.defaultValue}
                    placeholder={t(props.placeholder)}
                    onChange={(value) => props.onChange(value)}
                    dataCy="testSelectDate"
                    disabledFuture={props.disabledFuture}
                    disabled={props.disabled}
                    style={{
                        backgroundColor: props.disabled
                            ? colors.lightNeutral
                            : colors.white,
                    }}
                />
            );
        case "email":
            return (
                <AletheiaInput
                    placeholder={t(props.placeholder)}
                    type={props.type}
                    onChange={(value) => props.onChange(value)}
                    defaultValue={props.defaultValue}
                    data-cy={props["data-cy"]}
                    white="true"
                />
            );
        default:
            return null;
    }
};

export default DynamicInput;
