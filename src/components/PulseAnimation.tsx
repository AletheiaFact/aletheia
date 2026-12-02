import React from "react";
import styled, { keyframes } from "styled-components";

interface PulseAnimationProps {
    pulse: boolean;
    startColor: string;
    endColor: string;
    startSize: number;
    endSize: number;
    children: React.ReactNode;
    style?: React.CSSProperties;
}

type AnimatedDivProps = {
    $pulse: boolean;
    $startColor: string;
    $endColor: string;
    $startSize: number;
    $endSize: number;
};

// keyframes() names each color and size combination, so two of them on the
// page, or one after the other, do not overwrite each other.
const pulseKeyframes = ({
    $startColor,
    $endColor,
    $startSize,
    $endSize,
}: AnimatedDivProps) => keyframes`
    0% {
        box-shadow: 0px 0px 0px ${$startSize}px ${$startColor};
    }

    100% {
        box-shadow: 0px 0px 0px ${$endSize}px ${$endColor};
    }
`;

const AnimatedDiv = styled.div<AnimatedDivProps>`
    animation-name: ${pulseKeyframes};
    animation-duration: 2s;
    animation-timing-function: ease-in-out;
    animation-direction: alternate;
    animation-iteration-count: ${({ $pulse }) => ($pulse ? "infinite" : 0)};
    animation-play-state: running;
`;

const PulseAnimation = ({
    pulse,
    startColor,
    endColor,
    startSize,
    endSize,
    children,
    style,
}: PulseAnimationProps) => {
    return (
        <AnimatedDiv
            style={style}
            $pulse={pulse}
            $startColor={startColor}
            $endColor={endColor}
            $startSize={startSize}
            $endSize={endSize}
        >
            {children}
        </AnimatedDiv>
    );
};

export default PulseAnimation;
