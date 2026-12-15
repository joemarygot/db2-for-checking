## Please read this file if you wish to navigate through the steps and to get familiar why it is structured this way.

**Also to get familiar to which steps are applicant to which user role**

## Structure

```
src/app/features/users/components/create-user/steps/
├── create-new-user/
│   ├── create-new-user.component.ts
│   └── create-new-user.component.html
├── input-information/
│   ├── input-information.component.ts
│   ├── input-information.component.html
│   └── roles/
│       ├── dealer/
│       │   ├── dealer.component.ts
│       │   └── dealer.component.html
│       ├── sub-dealer/
│       │   ├── sub-dealer.component.ts
│       │   └── sub-dealer.component.html
│       └── viewer/
│           ├── viewer.component.ts
│           └── viewer.component.html
└── review-and-submit/
    ├── review-and-submit.component.ts
    └── review-and-submit.component.html
```
