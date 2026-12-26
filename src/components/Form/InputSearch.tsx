import React from "react";
import { TextField, InputAdornment } from "@mui/material";
import styled from "styled-components";
import colors from "../../styles/colors";

const InputSearchStyled = styled(TextField)`
    .MuiInputAdornment-root {
        color: ${colors.primary};
    }
    .MuiOutlinedInput-root {
        background: ${({ $backgroundColor = colors.lightNeutral }) =>
        $backgroundColor};
        box-shadow: 0px 2px 2px ${colors.shadow};
        border-radius: 4px;
        &:focus-within {
            border-color: ${colors.neutralTertiary};
        }
    }
    .MuiOutlinedInput-input {
        background: ${({ $backgroundColor = colors.lightNeutral }) =>
        $backgroundColor};
        color: ${colors.blackSecondary};
        &::placeholder {
            color: ${colors.blackSecondary};
        }
    }
`;

const InputSearch = ({
    callback,
    prefix,
    suffix,
    backgroundColor,
    ...props
}: any) => {
    let timeout: NodeJS.Timeout;

    const doSearch = (e) => {
        if (callback) {
            const searchText = e.target.value;
            if (timeout) clearTimeout(timeout);
            timeout = setTimeout(() => {
                callback(searchText);
            }, 1000);
        }
    };

    return (
        <InputSearchStyled
            variant="outlined"
            placeholder={props.placeholder || ""}
            size="large"
            $backgroundColor={backgroundColor}
            onChange={(e) => doSearch(e)}
            InputProps={{
                startAdornment: prefix ? (
                    <InputAdornment position="start">{prefix}</InputAdornment>
                ) : null,
                endAdornment: suffix ? (
                    <InputAdornment position="end">{suffix}</InputAdornment>
                ) : null,
            }}
            data-cy={props["data-cy"] || "testInputSearchPersonality"}
            {...props}
        />
    );
};

export default InputSearch;
