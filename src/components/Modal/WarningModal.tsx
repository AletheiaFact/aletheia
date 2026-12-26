import React from "react";
import { ErrorOutlineOutlined } from "@mui/icons-material";
import { Grid } from "@mui/material";
import { useTranslation } from "next-i18next";
import AletheiaButton, { ButtonType } from "../AletheiaButton";
import { AletheiaModal, ModalCancelButton } from "./AletheiaModal.style";
import colors from "../../styles/colors";

const WarningModal = ({
    open,
    title,
    width,
    handleOk,
    handleCancel,
    ...props
}) => {
    const { t } = useTranslation();

    return (
        <AletheiaModal
            open={open}
            onCancel={handleCancel}
            width={width}
            {...props}
            style={{ alignSelf: "flex-start", paddingTop: "10vh" }}
            title={
                <Grid item style={{ display: "flex", marginTop: "-4px" }}>
                    <ErrorOutlineOutlined
                        style={{ fontSize: 26, color: colors.warning }}
                    />
                    <h2
                        style={{
                            margin: "0 0 0 10px",
                            paddingRight: 28,
                            fontFamily: "inherit",
                            fontSize: 16,
                            fontWeight: 600,
                            lineHeight: "18px",
                        }}
                    >
                        {t(title)}
                    </h2>
                </Grid>
            }
        >
            <Grid item
                style={{
                    marginTop: 16,
                    display: "flex",
                    justifyContent: "space-around",
                }}
            >
                <ModalCancelButton type="button" onClick={() => handleCancel()}>
                    <span
                        style={{
                            width: "auto",
                            textDecorationLine: "underline",
                        }}
                    >
                        {t("warningModal:cancelButton")}
                    </span>
                </ModalCancelButton>

                <AletheiaButton
                    onClick={handleOk}
                    type={ButtonType.primary}
                >
                    {t("warningModal:okButton")}
                </AletheiaButton>
            </Grid>
        </AletheiaModal>
    );
};

export default WarningModal;
