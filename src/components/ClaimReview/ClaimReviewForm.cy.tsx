/// <reference types="cypress" />

import React from "react";
import { Provider as AtomProvider } from "jotai";
import ClaimReviewForm from "./ClaimReviewForm";
import { VisualEditorContext } from "../Collaborative/VisualEditorProvider";
import { ReviewTaskMachineContext } from "../../machines/reviewTask/ReviewTaskMachineProvider";
import { createNewMachineService } from "../../machines/reviewTask/reviewTaskMachine";
import {
    currentUserId,
    isAuthResolved,
    isUserLoggedIn,
} from "../../atoms/currentUser";

const mountPublicTask = (loggedIn: boolean) => {
    const machineService = createNewMachineService(
        {
            value: "reported",
            context: {
                isPublicView: true,
                reviewData: { usersId: [] },
                review: {},
            },
        },
        "Fact-checking"
    );
    cy.mount(
        <AtomProvider
            initialValues={[
                [isAuthResolved, true],
                [isUserLoggedIn, loggedIn],
                [currentUserId, loggedIn ? "u1" : ""],
            ]}
        >
            <ReviewTaskMachineContext.Provider
                value={{
                    machineService,
                    reviewTaskType: "Claim",
                    reportModel: "Fact-checking",
                }}
            >
                <VisualEditorContext.Provider value={{ canShowEditor: false }}>
                    <ClaimReviewForm
                        dataHash="h1"
                        userIsReviewer={false}
                        componentStyle={{ span: 9 }}
                        target={{ _id: "c1" }}
                    />
                </VisualEditorContext.Provider>
            </ReviewTaskMachineContext.Provider>
        </AtomProvider>
    );
};

describe("ClaimReviewForm for a reader of the task", () => {
    beforeEach(() => {
        cy.stub(require("next-i18next"), "useTranslation").returns({
            t: (key: string) => key,
        });
    });

    it("shows a signed-in reader that the review is in progress", () => {
        mountPublicTask(true);
        cy.contains("claimReview:factCheckingInProgress").should("be.visible");
        cy.get('a[href="/login"]').should("not.exist");
    });

    it("also offers the login to a visitor", () => {
        mountPublicTask(false);
        cy.contains("claimReview:factCheckingInProgress").should("be.visible");
        cy.get('a[href="/login"]').should("be.visible");
    });
});
