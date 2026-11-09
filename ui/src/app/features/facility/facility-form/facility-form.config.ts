import {Facility} from '../../../core/models';
import {FormCard, FormType} from '../../../shared/forms/form-config';
import {ADDRESS_ITEM_FIELDS, IDENTIFIER_ITEM_FIELDS} from '../../../shared/forms/common-fields';

/** Facility form layout — section order matches the previous UI. */
export const FACILITY_FORM_CONFIG: FormCard<Facility>[] = [
  {
    title: 'Facility name and type',
    fields: [
      {type: FormType.text, title: 'Name', attributeName: 'nameDisplay', required: true},
      {type: FormType.code, title: 'Type', attributeName: 'type', codeMapLabel: 'FACILITY_TYPE'},
    ],
  },
  {
    title: 'Identifiers',
    fields: [
      {
        type: FormType.list,
        title: 'Identifier',
        attributeName: 'identifiers',
        itemFields: IDENTIFIER_ITEM_FIELDS,
        itemDefault: {value: '', system: '', type: ''},
        itemLabel: (item) => (item['type'] as string) ?? '',
      },
    ],
  },
  {
    title: 'Address',
    fields: [
      {
        type: FormType.list,
        title: 'Address',
        attributeName: 'addresses',
        itemFields: ADDRESS_ITEM_FIELDS,
        itemDefault: {},
        itemLabel: (item) => (item['addressCity'] as string) ?? '',
      },
    ],
  },
  {
    title: 'Parent facility',
    fields: [
      {
        type: FormType.select,
        title: 'Parent facility',
        attributeName: 'parentFacility',
        // Options are supplied at render time from the facilities already
        // in the store; the field stores the parent id as a plain number
        // and the submit path re-wraps it as { id }.
        options: [],
      },
    ],
  },
];
