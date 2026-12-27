import { useTranslation } from "next-i18next";
import React from "react";

// A value the organisation has not supplied or decided yet. Shown instead of
// a blank or a placeholder number.
const ToBePublished = ({ what }: { what?: string }) => {
    const { t } = useTranslation();
    return (
        <span className="institutional-pending" data-cy="testToBePublished">
            {t("common:toBePublished")}
            {what ? `: ${what}` : ""}
        </span>
    );
};

export default ToBePublished;
