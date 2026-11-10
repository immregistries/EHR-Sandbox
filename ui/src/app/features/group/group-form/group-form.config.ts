import {EhrGroup, EhrGroupCharacteristic} from '../../../core/models';
import {FormCard, FormType} from '../../../shared/forms/form-config';
import {IDENTIFIER_ITEM_FIELDS} from '../../../shared/forms/common-fields';

export const GROUP_CHARACTERISTIC_ITEM_FIELDS = [
  {type: FormType.text, title: 'Kind system', attributeName: 'codeSystem'},
  {type: FormType.text, title: 'Kind code', attributeName: 'codeValue'},
  {type: FormType.text, title: 'Value', attributeName: 'value'},
  {type: FormType.boolean, title: 'Exclude', attributeName: 'exclude'},
] as FormCard<EhrGroupCharacteristic>['fields'];

export const GROUP_FORM_CONFIG: FormCard<EhrGroup>[] = [
  {
    title: 'Group definition',
    fields: [
      {type: FormType.text, title: 'Name', attributeName: 'name', required: false},
      {type: FormType.text, title: 'Description', attributeName: 'description'},
      {type: FormType.text, title: 'Type', attributeName: 'type'},
      {type: FormType.text, title: 'Code', attributeName: 'code'},
      {
        type: FormType.select,
        title: 'IIS',
        attributeName: 'immunizationRegistry',
        options: [],
      },
    ],
  },
  {
    title: 'Identifiers',
    note: 'Identifiers are required for FHIR R4 operations; optional otherwise.',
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
    title: 'Characteristics',
    fields: [
      {
        type: FormType.list,
        title: 'Characteristic',
        attributeName: 'ehrGroupCharacteristics',
        itemFields: GROUP_CHARACTERISTIC_ITEM_FIELDS,
        itemDefault: {},
        itemLabel: (item) => (item['codeValue'] as string) ?? '',
      },
    ],
  },
];
