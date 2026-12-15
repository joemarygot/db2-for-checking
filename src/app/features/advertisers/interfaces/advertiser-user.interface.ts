export interface LabeledValue {
    label: string;
    value: string;
}

export interface AdvertiserData {
    id: LabeledValue;
    name: LabeledValue;
    image: string;
    dealerInfo: LabeledValue[];
}
