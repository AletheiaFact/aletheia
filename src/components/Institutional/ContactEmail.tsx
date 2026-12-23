import { useTranslation } from "next-i18next";
import React from "react";
import AletheiaButton, { ButtonType } from "../AletheiaButton";

/**
 * The organisation's contact address (common:contactEmail). With `request`,
 * the namespace of a page that has `request.button` and `request.subject`,
 * it also shows a button that opens a message with that subject.
 */
const ContactEmail = ({ request }: { request?: string }) => {
    const { t } = useTranslation();
    const email = t("common:contactEmail");
    return (
        <p className="institutional-contact">
            {request && (
                <AletheiaButton
                    type={ButtonType.primary}
                    href={`mailto:${email}?subject=${encodeURIComponent(
                        t(`${request}:request.subject`)
                    )}`}
                    data-cy="testRequestCorrectionButton"
                >
                    {t(`${request}:request.button`)}
                </AletheiaButton>
            )}
            <a href={`mailto:${email}`} data-cy="testContactEmailLink">
                {email}
            </a>
        </p>
    );
};

export default ContactEmail;
