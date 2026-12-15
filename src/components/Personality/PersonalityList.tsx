import { Grid } from "@mui/material";
import { useTranslation } from "next-i18next";
import React, { useMemo } from "react";

import api from "../../api/personality";
import BaseList from "../List/BaseList";
import Seo from "../Seo";
import PersonalitySkeleton from "../Skeleton/PersonalitySkeleton";
import PersonalityCard from "./PersonalityCard";
import PersonalityCreateCTA from "./PersonalityCreateCTA";
import { useAtom } from "jotai";
import { currentNameSpace } from "../../atoms/namespace";
import { NameSpaceEnum } from "../../types/Namespace";
import { currentUserRole } from "../../atoms/currentUser";
import { isStaff } from "../../utils/GetUserPermission";

const PersonalityList = () => {
    const { i18n, t } = useTranslation();
    const [nameSpace] = useAtom(currentNameSpace);
    const [role] = useAtom(currentUserRole);
    // BaseList fetches again whenever this object changes, so a new one on
    // each render would reload the list (and replace its buttons) for nothing.
    const filter = useMemo(() => ({ i18n, nameSpace }), [i18n, nameSpace]);
    // Only staff can create personalities (POST api/personality).
    const createPersonalityCTA = !isStaff(role) ? (
        <></>
    ) : (
        <Grid
            container
            style={{
                flexDirection: "column",
                alignItems: "center",
                width: "100%",
            }}
        >
            <PersonalityCreateCTA
                href={
                    nameSpace !== NameSpaceEnum.Main
                        ? `/${nameSpace}/personality/search`
                        : "/personality/search"
                }
            />
        </Grid>
    );
    return (
        <>
            <Seo
                title={t("seo:personalityListTitle")}
                description={t("seo:personalityListDescription")}
            />
            <BaseList
                apiCall={api.getPersonalities}
                filter={filter}
                style={{ paddingTop: 10 }}
                emptyFallback={createPersonalityCTA}
                renderItem={(p) =>
                    p && (
                        <PersonalityCard
                            personality={p}
                            summarized={true}
                            key={p._id}
                        />
                    )
                }
                footer={createPersonalityCTA}
                skeleton={<PersonalitySkeleton />}
            />
        </>
    );
};
export default PersonalityList;
