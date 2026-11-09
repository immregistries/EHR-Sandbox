import {Tenant} from '../../../core/models';
import {FormCard, FormType} from '../../../shared/forms/form-config';

export const TENANT_FORM_CONFIG: FormCard<Tenant>[] = [
  {
    title: 'Environment / Tenant',
    note: 'A sandbox works with independent testing environments, which can then include multiple facilities.',
    fields: [
      {type: FormType.text, title: 'Tenant name', attributeName: 'nameDisplay', required: true, span: 3},
      {type: FormType.text, title: 'Alias', attributeName: 'alias', span: 2, hint: () => 'Shown in the selection menu'},
    ],
  },
];
