import { ComponentMeta, ComponentStory } from "@storybook/react";
import CongressMemberCard from "../../../components/Congress/CongressMemberCard";

export default {
    title: "Components/Congress/CongressMemberCard",
    component: CongressMemberCard,
    decorators: [
        (Story) => (
            <div style={{ width: "340px" }}>
                <Story />
            </div>
        ),
    ],
    args: {
        member: {
            _id: "1",
            house: "camara",
            externalId: "1",
            name: "Fulana de Exemplo",
            party: "ABC",
            state: "SP",
            inOffice: true,
            personality: {
                _id: "1",
                slug: "fulana-de-exemplo",
                name: "Fulana de Exemplo",
            },
            speechCount: 42,
            checkedCount: 3,
        },
    },
} as ComponentMeta<typeof CongressMemberCard>;

const Template: ComponentStory<typeof CongressMemberCard> = (args) => (
    <CongressMemberCard {...args} />
);

export const Default = Template.bind({});

export const WithoutPage = Template.bind({});
WithoutPage.args = {
    member: {
        _id: "2",
        house: "senado",
        externalId: "2",
        name: "Beltrano Modelo",
        party: "XYZ",
        state: "RJ",
        inOffice: true,
        speechCount: 0,
        checkedCount: 0,
    },
};
