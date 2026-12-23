import { useTranslation } from "next-i18next";
import React from "react";
import { toMethodologyLanguage } from "../../../lib/classification-methodology";
import AletheiaButton, { ButtonType } from "../AletheiaButton";
import DonationCard from "../DonationCard";
import ToBePublished from "./ToBePublished";
import { transparencyData } from "./transparency.data";
import {
    FundingRow,
    FundingSource,
    PendingFundingRow,
    Person,
    buildFundingViews,
    formatLongDate,
    parseTransparencyData,
    pendingFundingRows,
    sourceName,
} from "./transparency.schema";

const data = parseTransparencyData(transparencyData);

const useLabels = () => {
    const { t, i18n } = useTranslation();
    return {
        t,
        locale: i18n.language,
        language: toMethodologyLanguage(i18n.language),
        label: (key: string, options?: Record<string, unknown>) =>
            t(`fundingTransparency:labels.${key}`, options),
    };
};

const Fact = ({ label, value }: { label: string; value?: React.ReactNode }) => (
    <>
        <dt>{label}</dt>
        <dd>{value || <ToBePublished />}</dd>
    </>
);

export const LegalIdentity = () => {
    const { t, label, language, locale } = useLabels();
    const { legalName, legalForm, foundedOn } = data.organization;
    return (
        <dl className="institutional-facts">
            <Fact label={label("legalName")} value={legalName} />
            <Fact label={label("legalForm")} value={legalForm?.[language]} />
            <Fact
                label={label("taxId")}
                value={t("footer:legalRegistration")}
            />
            <Fact label={label("address")} value={t("footer:adressStreet")} />
            <Fact
                label={label("founded")}
                value={foundedOn && formatLongDate(foundedOn, locale)}
            />
            <Fact
                label={label("statute")}
                value={
                    <a
                        href={t("footer:sections.institutional.links.statuteUrl")}
                        target="_blank"
                        rel="noreferrer"
                    >
                        {t("footer:sections.contact.statuteCta")}
                    </a>
                }
            />
        </dl>
    );
};

const People = ({ people }: { people?: Person[] }) => {
    const { language } = useLabels();
    return people ? (
        <ul>
            {people.map(({ name, role, bio }) => (
                <li key={name}>
                    {name}, {role[language]}
                    {bio && `. ${bio[language]}`}
                </li>
            ))}
        </ul>
    ) : null;
};

export const Governance = () => {
    const { label, language } = useLabels();
    const { structure, board, editorialControl, editorialTeam } =
        data.governance;
    return (
        <dl className="institutional-facts">
            <Fact label={label("structure")} value={structure?.[language]} />
            <Fact
                label={label("board")}
                value={board && <People people={board} />}
            />
            <Fact
                label={label("editorialControl")}
                value={editorialControl?.[language]}
            />
            <Fact
                label={label("editorialTeam")}
                value={editorialTeam && <People people={editorialTeam} />}
            />
        </dl>
    );
};

const SourceName = ({ source }: { source: FundingSource }) => {
    const { t, language } = useLabels();
    const name =
        sourceName(source, language) ??
        t(`fundingTransparency:kinds.${source.kind}`);
    return source.url ? (
        <a href={source.url} target="_blank" rel="noreferrer">
            {name}
        </a>
    ) : (
        <>{name}</>
    );
};

// `withYear` adds the year column of the table that lists income of more
// than one year; a row without a year shows it as to be published.
const FundingTable = ({
    caption,
    rows,
    total,
    withYear = false,
}: {
    caption: string;
    rows: (FundingRow & Pick<PendingFundingRow, "year">)[];
    total?: number;
    withYear?: boolean;
}) => {
    const { label, locale } = useLabels();
    const money = new Intl.NumberFormat(locale, {
        style: "currency",
        currency: data.funding.currency,
    });
    const percent = new Intl.NumberFormat(locale, {
        style: "percent",
        maximumFractionDigits: 1,
    });
    const amount = (value?: number) =>
        value === undefined ? <ToBePublished /> : money.format(value);
    return (
        <table className="institutional-table" data-cy="testFundingTable">
            <caption>{caption}</caption>
            <thead>
                <tr>
                    {withYear && <th scope="col">{label("year")}</th>}
                    <th scope="col">{label("source")}</th>
                    <th scope="col">{label("amount")}</th>
                    <th scope="col">{label("share")}</th>
                </tr>
            </thead>
            <tbody>
                {rows.map(({ source, year, amount: value, share }) => (
                    <tr key={`${year ?? ""}-${source.id}`}>
                        {withYear && <td>{year ?? <ToBePublished />}</td>}
                        <th scope="row">
                            <SourceName source={source} />
                        </th>
                        <td>{amount(value)}</td>
                        <td>
                            {share === undefined ? (
                                <ToBePublished />
                            ) : (
                                percent.format(share)
                            )}
                        </td>
                    </tr>
                ))}
            </tbody>
            <tfoot>
                <tr>
                    {withYear && <td />}
                    <th scope="row">{label("total")}</th>
                    <td>{amount(total)}</td>
                    <td />
                </tr>
            </tfoot>
        </table>
    );
};

export const FundingByYear = () => {
    const { label } = useLabels();
    const views = buildFundingViews(data);
    const pending = pendingFundingRows(data);
    return (
        <>
            {views.map(({ year, rows, total, accountsUrl }) => (
                <React.Fragment key={year}>
                    <FundingTable
                        caption={label("income", { year })}
                        rows={rows}
                        total={total}
                    />
                    <p>
                        {label("accounts", { year })}:{" "}
                        {accountsUrl ? (
                            <a
                                href={accountsUrl}
                                target="_blank"
                                rel="noreferrer"
                            >
                                {accountsUrl}
                            </a>
                        ) : (
                            <ToBePublished />
                        )}
                    </p>
                </React.Fragment>
            ))}
            {pending.length > 0 && (
                <FundingTable
                    caption={label("incomeByYear")}
                    rows={pending}
                    withYear
                />
            )}
            {views.length === 0 && pending.length === 0 && (
                <p>
                    {label("incomeByYear")}: <ToBePublished />
                </p>
            )}
        </>
    );
};

export const Donate = () => {
    const { t } = useLabels();
    return (
        <div className="institutional-donate">
            <AletheiaButton
                type={ButtonType.primary}
                href={t("home:donateUrlButton")}
                target="_blank"
                rel="noreferrer"
                data-cy="testTransparencyDonateButton"
            >
                {t("home:donateButton")}
            </AletheiaButton>
            <DonationCard />
        </div>
    );
};
