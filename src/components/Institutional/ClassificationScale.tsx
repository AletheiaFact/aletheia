import { useTranslation } from "next-i18next";
import React from "react";
import {
    DEFAULT_METHODOLOGY,
    getMethodology,
} from "../../../lib/classification-methodology";
import ClassificationText from "../ClassificationText";

// The default scale: labels from the methodology registry, definitions from
// the Manual de Checagem (methodology:definitions).
const ClassificationScale = () => {
    const { t } = useTranslation();
    return (
        <dl className="institutional-facts">
            {getMethodology(DEFAULT_METHODOLOGY).options.map(({ value }) => (
                <React.Fragment key={value}>
                    <dt>
                        <ClassificationText
                            classification={value}
                            methodology={DEFAULT_METHODOLOGY}
                        />
                    </dt>
                    <dd>{t(`methodology:definitions.${value}`)}</dd>
                </React.Fragment>
            ))}
        </dl>
    );
};

export default ClassificationScale;
