import React from "react";
import { Box, Link, Typography } from "@mui/material";
import { useAtom } from "jotai";
import { useTranslation } from "next-i18next";
import { currentNameSpace } from "../../atoms/namespace";
import colors from "../../styles/colors";
import type { CongressMember } from "../../types/Congress";
import { NameSpaceEnum } from "../../types/Namespace";
import CardBase from "../CardBase";

const CongressMemberCard = ({ member }: { member: CongressMember }) => {
    const { t } = useTranslation();
    const [nameSpace] = useAtom(currentNameSpace);
    const base =
        nameSpace && nameSpace !== NameSpaceEnum.Main ? `/${nameSpace}` : "";

    return (
        <CardBase style={{ height: "100%", marginBottom: 0 }}>
            <Box sx={{ p: 2, width: "100%" }} data-cy="testCongressMember">
                <Typography variant="h3" fontSize={18} sx={{ mb: 0.5 }}>
                    {member.personality ? (
                        <Link
                            href={`${base}/personality/${member.personality.slug}`}
                            sx={{ color: colors.primary }}
                            data-cy="testCongressMemberLink"
                        >
                            {member.name}
                        </Link>
                    ) : (
                        member.name
                    )}
                </Typography>
                <Typography variant="body2">
                    {t(`congress:roles.${member.house}`)} · {member.party}-
                    {member.state}
                </Typography>
                <Typography
                    variant="body2"
                    sx={{ mt: 1, color: colors.blackSecondary }}
                >
                    {t("congress:speechCount", { count: member.speechCount })}
                    <br />
                    {t("congress:checkedCount", { count: member.checkedCount })}
                </Typography>
                {!member.personality && (
                    <Typography
                        variant="body2"
                        sx={{ mt: 1, color: colors.blackSecondary }}
                    >
                        {t("congress:noPage")}
                    </Typography>
                )}
            </Box>
        </CardBase>
    );
};

export default CongressMemberCard;
