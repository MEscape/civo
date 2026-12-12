#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/0769d2f1e0849d430aac12ad45d470b9638a03b198b9050471ad9ae3e831ec83/contract';
import endContract from '../../snapshots/0769d2f1e0849d430aac12ad45d470b9638a03b198b9050471ad9ae3e831ec83/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/656d8313d617b80ea93a8f4725811e2ccb9a3560895fd76454bab8008e832a81/contract';
import startContract from '../../snapshots/656d8313d617b80ea93a8f4725811e2ccb9a3560895fd76454bab8008e832a81/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'legal_profiles',
        columns: [
          col('accessibilityFeedbackAddress', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('accessibilityFeedbackEmail', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('accessibilityFeedbackName', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('accessibilityFeedbackPhone', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('accessibilityFeedbackUrl', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('accessibilityMethod', 'text', {
            notNull: true,
            default: lit('self_assessment'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('accessibilityReviewDate', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('accessibilityStatementDate', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('accessibilityStatus', 'text', {
            notNull: true,
            default: lit('partially_compliant'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('analyticsEnabled', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('analyticsProvider', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('bundesland', 'text', {
            notNull: true,
            default: lit('DE-BY'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('city', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('contentResponsibleAddress', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('contentResponsibleName', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('country', 'text', {
            notNull: true,
            default: lit('DE'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('customProcessorsJson', 'jsonb', {
            notNull: true,
            codecRef: { codecId: 'pg/jsonb@1' },
          }),
          col('dpoAddress', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('dpoEmail', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('dpoName', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('dpoPhone', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('email', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('entityKind', 'text', {
            notNull: true,
            default: lit('public_body'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('externalMapsEnabled', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('fax', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('legalForm', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('marketingPixelsEnabled', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('nonAccessibleItems', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('organizationName', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('phone', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('postalCode', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('registerCourt', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('registerNumber', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('representatives', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('sessionReplayEnabled', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('streetAddress', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('supervisoryAuthorityOverride', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('tenantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('vatId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('websiteId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('websiteUrl', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'LegalProfile_a11y_date_rule_815fa474',
            sql`"accessibilityStatementDate" IS NULL OR "accessibilityStatementDate" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
          ),
          checkExpression(
            'LegalProfile_a11y_method_rule_b99bb1a1',
            sql`"accessibilityMethod" IN ('self_assessment', 'third_party_assessment', 'bitv_test')`,
          ),
          checkExpression(
            'LegalProfile_a11y_review_rule_720a4599',
            sql`"accessibilityReviewDate" IS NULL OR "accessibilityReviewDate" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
          ),
          checkExpression(
            'LegalProfile_a11y_status_rule_62999284',
            sql`"accessibilityStatus" IN ('fully_compliant', 'partially_compliant', 'non_compliant')`,
          ),
          checkExpression(
            'LegalProfile_entity_rule_d188733b',
            sql`"entityKind" IN ('public_body', 'private_organization')`,
          ),
          checkExpression(
            'LegalProfile_org_rule_4f147694',
            sql`char_length("organizationName") BETWEEN 1 AND 200`,
          ),
          checkExpression(
            'LegalProfile_processors_rule_0482f444',
            sql`jsonb_typeof("customProcessorsJson") = 'array'`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'legal_profiles',
        constraint: 'legal_profiles_websiteId_key',
        columns: ['websiteId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'legal_profiles',
        constraint: 'legal_profiles_websiteId_tenantId_key',
        columns: ['websiteId', 'tenantId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'legal_profiles',
        foreignKey: {
          name: 'legal_profiles_websiteId_tenantId_fkey',
          columns: ['websiteId', 'tenantId'],
          references: { schema: 'public', table: 'Website', columns: ['id', 'tenantId'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
