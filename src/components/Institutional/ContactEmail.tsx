import { useTranslation } from "next-i18next";
import React from "react";

// The organisation's contact address (common:contactEmail)
const ContactEmail = () => {
    const { t } = useTranslation();
    const email = t("common:contactEmail");
    return (
        <p className="institutional-contact">
            <a href={`mailto:${email}`} data-cy="testContactEmailLink">
                {email}
            </a>
        </p>
    );
};

export default ContactEmail;
