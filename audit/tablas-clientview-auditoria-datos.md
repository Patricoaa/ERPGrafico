# Auditoría de datos de las entidades de entity-view

- Entidades (`defineEntity`): **139**; serializers indexados: 200.
- Con serializer emparejado y campos resolubles: **58**; sin emparejar o sin resolver: **81**.
- Con campos declarados fuera de `table.columns`: **26**.
- **Leen un campo que la lista nunca envía:** **18**.
- Con datos fantasma en el tipo TS (no necesariamente un error): **34**.
- Con datos que el serializer envía y el tipo no declara: **48**.

Generado por `scripts/audit_entity_data.py`. **Confirmación en pantalla** (dev.imprentapyp.com): `purchaseReceipt.total_cost` y `saleReturn.customer_id` confirmados; `treasuryMovement` es falso positivo (la ficha de sesión POS usa otro serializer); `terminalBatch.transaction_count` verificado solo en código. El resto de los candidatos sigue sin verificar. El emparejamiento tipo→serializer es por nombre: revisar a mano los dudosos.

## Campos que la entidad lee y la lista nunca envía (vacíos siempre)

Es el hallazgo accionable: la vista lee un dato que el serializer de lista no incluye. Si la lectura tiene respaldo (`a ?? b`, `a || b`) la columna no queda vacía: revisar a mano cada caso.

| Entidad | Serializer | Campos leídos que no llegan |
|---|---|---|
| `purchaseInvoiceEntity` | `InvoiceListSerializer` | `supplier` |
| `statementEntity` | `BankStatementListSerializer` | `lines` |
| `statementLineEntity` | `BankStatementLineSerializer` | `matched_payment_info` |
| `attributeEntity` | `ProductAttributeSerializer` | `code`, `value_type`, `values` |
| `categoryEntity` | `ProductCategorySerializer` | `parent_name` |
| `inventoryDocumentDetailEntity` | `InventoryDocumentDetailSerializer` | `source_warehouse_name`, `warehouse`, `warehouse_name` |
| `productEntity` | `ProductListSerializer` | `image` |
| `workOrderEntity` | `WorkOrderListSerializer` | `product_description` |
| `purchaseNoteEntity` | `InvoiceListSerializer` | `supplier_name` |
| `purchaseOrderEntity` | `PurchaseOrderSerializer` | `status_display` |
| `purchaseReceiptEntity` | `PurchaseReceiptSerializer` | `total_cost` |
| `purchaseReceiptLineEntity` | `PurchaseReceiptLineSerializer` | `uom_name` |
| `purchaseReturnLineEntity` | `PurchaseReturnLineSerializer` | `quantity_returned` |
| `subscriptionEntity` | `SubscriptionSerializer` | `supplier_id` |
| `saleReturnEntity` | `SaleReturnSerializer` | `customer_id` |
| `saleReturnLineEntity` | `SaleReturnLineSerializer` | `quantity_returned` |
| `terminalBatchEntity` | `TerminalBatchSerializer` | `batch_number`, `is_settled`, `transaction_count` |
| `treasuryMovementEntity` | `TreasuryMovementListSerializer` | `created_by_name`, `justify_reason_display`, `notes` |

## Datos fantasma en el tipo TS (no necesariamente un error)

Un tipo compartido entre lista y detalle suele traer campos que solo el detalle envía. Se listan para limpiar el tipo o dividirlo.


| Entidad | Tipo | Serializer | Propiedades |
|---|---|---|---|
| `purchaseInvoiceEntity` | `Invoice` | `InvoiceListSerializer` | `adjustments`, `corrected_invoice`, `customer_name`, `due_date`, `items`, `order_delivery_status`, `po_receiving_status`, `serialized_payments`, `service_obligation`, `supplier`, `supplier_name` |
| `salesInvoiceEntity` | `Invoice` | `InvoiceListSerializer` | `adjustments`, `corrected_invoice`, `customer_name`, `due_date`, `items`, `order_delivery_status`, `po_receiving_status`, `serialized_payments`, `service_obligation`, `supplier`, `supplier_name` |
| `contactEntity` | `Contact` | `ContactListSerializer` | `address`, `city`, `credit_days`, `payment_terms` |
| `statementEntity` | `BankStatement` | `BankStatementListSerializer` | `lines`, `notes` |
| `statementLineEntity` | `BankStatementLine` | `BankStatementLineSerializer` | `matched_payment_info` |
| `employeeEntity` | `Employee` | `EmployeeSerializer` | `created_at`, `updated_at` |
| `payrollEntity` | `Payroll` | `PayrollListSerializer` | `allocations`, `balance`, `cap_warning`, `employee_detail`, `items`, `notes`, `payments` |
| `attributeEntity` | `Attribute` | `ProductAttributeSerializer` | `code`, `is_required`, `value_type`, `values` |
| `categoryEntity` | `Category` | `ProductCategorySerializer` | `parent_name` |
| `inventoryDocumentDetailEntity` | `InventoryDocumentDetail` | `InventoryDocumentDetailSerializer` | `source_warehouse`, `source_warehouse_name`, `warehouse`, `warehouse_name` |
| `productEntity` | `Product` | `ProductListSerializer` | `allowed_sale_uoms`, `category_id`, `image`, `image_catalog`, `is_child_variant`, `mfg_enable_postpress`, `mfg_enable_prepress`, `mfg_enable_press`, `mfg_prepress_design`, `mfg_prepress_folio`, `mfg_press_digital`, `mfg_press_offset`, `mfg_press_special`, `pricing`, `purchase_uom_name`, `qty_on_hand`, `total_stock`, `uom_category`, `variant_display_name`, `variants` |
| `productVariantEntity` | `Product` | `ProductListSerializer` | `allowed_sale_uoms`, `category_id`, `image`, `image_catalog`, `is_child_variant`, `mfg_enable_postpress`, `mfg_enable_prepress`, `mfg_enable_press`, `mfg_prepress_design`, `mfg_prepress_folio`, `mfg_press_digital`, `mfg_press_offset`, `mfg_press_special`, `pricing`, `purchase_uom_name`, `qty_on_hand`, `total_stock`, `uom_category`, `variant_display_name`, `variants` |
| `partnerEntity` | `Partner` | `PartnerListSerializer` | `partner_account_id` |
| `retainedEarningsEntity` | `Partner` | `PartnerListSerializer` | `partner_account_id` |
| `bomEntity` | `BOM` | `BillOfMaterialsSerializer` | `notes` |
| `workOrderEntity` | `WorkOrder` | `WorkOrderListSerializer` | `attachments`, `checkout_files`, `materials`, `next_stage`, `prepress_archive`, `product_description`, `production_discrepancy`, `production_outcome`, `requires_postpress`, `requires_prepress`, `requires_press`, `sale_customer_rut`, `sale_line`, `sale_order_date`, `sale_order_delivery_date`, `side_effects`, `stage_data`, `stage_history`, `stage_plan`, `total_price`, `uom_id`, `warehouse_name`, `workflow_tasks` |
| `workOrderMaterialEntity` | `WorkOrderMaterial` | `WorkOrderMaterialSerializer` | `uom_category` |
| `payrollEntity` | `Payroll` | `PayrollListSerializer` | `allocations`, `balance`, `cap_warning`, `employee_detail`, `items`, `notes`, `payments` |
| `purchaseNoteEntity` | `Invoice` | `InvoiceListSerializer` | `adjustments`, `corrected_invoice`, `customer_name`, `due_date`, `items`, `order_delivery_status`, `po_receiving_status`, `serialized_payments`, `service_obligation`, `supplier`, `supplier_name` |
| `purchaseOrderEntity` | `PurchaseOrderAPI` | `PurchaseOrderSerializer` | `status_display`, `supplier_reference` |
| `purchaseReceiptEntity` | `PurchaseReceipt` | `PurchaseReceiptSerializer` | `total_cost` |
| `purchaseReceiptLineEntity` | `PurchaseReceiptLine` | `PurchaseReceiptLineSerializer` | `uom_name` |
| `purchaseReturnLineEntity` | `PurchaseReturnLine` | `PurchaseReturnLineSerializer` | `quantity_returned` |
| `subscriptionEntity` | `Subscription` | `SubscriptionSerializer` | `payment_day`, `payment_day_type`, `payment_interval_days`, `supplier_id` |
| `posSessionEntity` | `POSSession` | `POSSessionSerializer` | `current_cash`, `id_display` |
| `saleReturnEntity` | `SaleReturn` | `SaleReturnSerializer` | `customer_id` |
| `saleReturnLineEntity` | `SaleReturnLine` | `SaleReturnLineSerializer` | `quantity_returned` |
| `bankLoanEntity` | `BankLoan` | `BankLoanSerializer` | `credit_line`, `credit_line_display`, `credit_line_id` |
| `terminalBatchEntity` | `TerminalBatch` | `TerminalBatchSerializer` | `batch_number`, `closed_at`, `commission_amount`, `is_settled`, `opened_at`, `payment_method`, `payment_method_name`, `transaction_count` |
| `terminalDeviceEntity` | `PaymentTerminalDevice` | `PaymentTerminalDeviceSerializer` | `is_active`, `model` |
| `terminalProviderEntity` | `PaymentTerminalProvider` | `PaymentTerminalProviderSerializer` | `commission_product_name`, `config` |
| `terminalProviderApiKeyEntity` | `PaymentTerminalProvider` | `PaymentTerminalProviderSerializer` | `commission_product_name`, `config` |
| `treasuryAccountEntity` | `TreasuryAccount` | `TreasuryAccountSerializer` | `identifier` |
| `treasuryMovementEntity` | `TreasuryMovement` | `TreasuryMovementListSerializer` | `billed_in_statement`, `card_purchase_group`, `card_purchase_group_detail`, `created_by`, `created_by_name`, `document_info`, `from_account_account_id`, `from_account_code`, `from_container_name`, `installment_number`, `involved_accounts`, `is_billed`, `is_installment_interest`, `justify_reason`, `justify_reason_display`, `notes`, `pos_session`, `reference`, `to_account_account_id`, `to_account_code`, `to_container_name` |

## Datos que el serializer envía y el tipo TS no declara

| Entidad | Serializer | Campos |
|---|---|---|
| `journalEntryEntity` | `JournalEntrySerializer` | `created_at` |
| `purchaseInvoiceEntity` | `InvoiceListSerializer` | `contact`, `created_at`, `is_tax_exempt`, `payment_method`, `payment_method_display`, `sii_document_code`, `total_discount_amount`, `total_net`, `total_tax`, `updated_at` |
| `salesInvoiceEntity` | `InvoiceListSerializer` | `contact`, `created_at`, `is_tax_exempt`, `payment_method`, `payment_method_display`, `sii_document_code`, `total_discount_amount`, `total_net`, `total_tax`, `updated_at` |
| `contactEntity` | `ContactListSerializer` | `credit_balance`, `last_sale_date`, `partner_balance`, `partner_dividends_payable_balance`, `partner_earnings_balance`, `partner_equity_percentage`, `partner_excess_capital`, `partner_net_equity`, `partner_pending_capital`, `partner_provisional_withdrawals_balance`, `partner_total_contributions`, `roles` |
| `statementEntity` | `BankStatementListSerializer` | `status` |
| `statementLineEntity` | `BankStatementLineSerializer` | `PATCHABLE_STATUSES`, `amount`, `exclusion_notes`, `exclusion_reason`, `has_warning`, `notes`, `pk`, `reconciled_at`, `reconciled_by`, `reconciled_by_id`, `reconciled_by_name`, `reconciliation_match`, `reconciliation_match_id`, `statement`, `statement_id`, `value_date`, `warning_message` |
| `budgetEntity` | `BudgetSerializer` | `created_at`, `items` |
| `absenceEntity` | `AbsenceSerializer` | `employee_display_id` |
| `employeeEntity` | `EmployeeSerializer` | `asignacion_familiar_display` |
| `payrollEntity` | `PayrollListSerializer` | `previred_paid_amount`, `remuneration_paid_amount` |
| `attributeEntity` | `ProductAttributeSerializer` | `created_at` |
| `inventoryDocumentDetailEntity` | `InventoryDocumentDetailSerializer` | `destination_location`, `destination_location_name`, `source_location`, `source_location_name`, `source_warehouse_id`, `warehouse_id` |
| `productEntity` | `ProductListSerializer` | `attribute_values_data`, `category`, `effective_price`, `is_favorite`, `is_variable_amount`, `last_purchase_price`, `preferred_supplier`, `preferred_supplier_name`, `purchase_uom`, `receiving_warehouse`, `sale_uom`, `sale_uom_name` |
| `productVariantEntity` | `ProductListSerializer` | `attribute_values_data`, `category`, `effective_price`, `is_favorite`, `is_variable_amount`, `last_purchase_price`, `preferred_supplier`, `preferred_supplier_name`, `purchase_uom`, `receiving_warehouse`, `sale_uom`, `sale_uom_name` |
| `stockMoveEntity` | `StockMoveSerializer` | `created_at`, `destination_location_id`, `journal_entry`, `journal_entry_id`, `journal_entry_number`, `notes`, `pk`, `product`, `product_id`, `reference`, `reference_code`, `source_content_type`, `source_content_type_id`, `source_location_id`, `source_object_id`, `source_quantity`, `source_uom`, `source_uom_id`, `unit_cost`, `uom`, `uom_abbreviation`, `uom_id` |
| `uomEntity` | `UoMSerializer` | `category_id`, `created_at`, `display_abbr`, `display_name`, `display_name_plural`, `frozen_fields`, `pk`, `updated_at` |
| `uomCategoryEntity` | `UoMCategorySerializer` | `created_at`, `pk`, `updated_at` |
| `partnerEntity` | `PartnerListSerializer` | `partner_since`, `partner_total_withdrawals` |
| `retainedEarningsEntity` | `PartnerListSerializer` | `partner_since`, `partner_total_withdrawals` |
| `bomEntity` | `BillOfMaterialsSerializer` | `category_name`, `created_at`, `pk`, `product_id`, `total_estimated_minutes`, `yield_uom_id` |
| `workOrderEntity` | `WorkOrderListSerializer` | `cancellation_limit_stage`, `estimated_completion_date`, `is_rectified`, `no_materials_required`, `production_progress`, `related_contact`, `updated_at` |
| `workOrderMaterialEntity` | `WorkOrderMaterialSerializer` | `component_cost`, `component_id`, `created_at`, `pk`, `purchase_line`, `purchase_line_id`, `supplier_id`, `unit_cost_snapshot`, `uom_id`, `work_order`, `work_order_id` |
| `payrollEntity` | `PayrollListSerializer` | `previred_paid_amount`, `remuneration_paid_amount` |
| `purchaseNoteEntity` | `InvoiceListSerializer` | `contact`, `created_at`, `is_tax_exempt`, `payment_method`, `payment_method_display`, `sii_document_code`, `total_discount_amount`, `total_net`, `total_tax`, `updated_at` |
| `purchaseOrderEntity` | `PurchaseOrderSerializer` | `invoices`, `invoicing_status`, `payment_status`, `receipts` |
| `purchaseReceiptEntity` | `PurchaseReceiptSerializer` | `created_at`, `delivery_reference`, `journal_entry`, `journal_entry_id`, `notes`, `pk`, `purchase_order`, `purchase_order_id`, `receipt_type`, `related_note`, `related_note_display`, `related_note_id`, `total`, `total_net`, `total_tax`, `updated_at`, `warehouse`, `warehouse_id` |
| `purchaseReceiptLineEntity` | `PurchaseReceiptLineSerializer` | `pk`, `product_code`, `product_id`, `purchase_line`, `purchase_line_id`, `receipt`, `receipt_id`, `stock_move_id`, `total_cost`, `unit_cost`, `uom`, `uom_id` |
| `purchaseReturnEntity` | `PurchaseReturnSerializer` | `created_at`, `credit_note`, `credit_note_id`, `journal_entry`, `journal_entry_id`, `notes`, `pk`, `purchase_order`, `purchase_order_id`, `total`, `total_net`, `total_tax`, `updated_at`, `warehouse`, `warehouse_id` |
| `purchaseReturnLineEntity` | `PurchaseReturnLineSerializer` | `pk`, `product_code`, `product_id`, `quantity`, `return_doc`, `return_doc_id`, `stock_move_id`, `total_cost`, `unit_cost`, `uom`, `uom_id` |
| `subscriptionEntity` | `SubscriptionSerializer` | `created_at`, `supplier`, `updated_at` |
| `posSessionEntity` | `POSSessionSerializer` | `cash_movements`, `closed_by`, `closed_by_id`, `closed_by_name`, `ledger_baseline_at`, `notes`, `opener_mode`, `pk`, `terminal`, `terminal_details`, `terminal_id`, `treasury_account_id`, `user_id`, `uses_cash_ledger` |
| `posTerminalEntity` | `POSTerminalSerializer` | `allowed_payment_method_ids`, `allowed_payment_method_types`, `allowed_treasury_account_ids`, `allowed_treasury_accounts`, `created_at`, `default_treasury_account`, `default_treasury_account_balance`, `default_treasury_account_code`, `updated_at` |
| `saleDeliveryEntity` | `SaleDeliverySerializer` | `created_at`, `delivery_type`, `journal_entry`, `journal_entry_id`, `notes`, `pk`, `related_note`, `related_note_display`, `related_note_id`, `sale_order`, `sale_order_id`, `total`, `total_net`, `total_tax`, `updated_at`, `warehouse`, `warehouse_id` |
| `saleDeliveryLineEntity` | `SaleDeliveryLineSerializer` | `delivery`, `delivery_id`, `order_quantity`, `pk`, `product_code`, `product_id`, `sale_line`, `sale_line_id`, `stock_move_id`, `subtotal`, `total_cost`, `unit_cost`, `unit_price`, `unit_price_gross`, `uom`, `uom_id`, `work_order`, `work_order_id` |
| `saleOrderEntity` | `SaleOrderSerializer` | `credit_approval_task_details`, `credit_assignment_origin`, `credit_assignment_origin_display`, `delivery_date`, `document`, `effective_total`, `production_progress`, `salesperson`, `serialized_payments`, `total_discount_amount`, `total_tax`, `updated_at`, `work_orders` |
| `saleReturnEntity` | `SaleReturnSerializer` | `created_at`, `credit_note`, `credit_note_id`, `journal_entry`, `journal_entry_id`, `notes`, `pk`, `sale_order`, `sale_order_id`, `total`, `total_net`, `total_tax`, `updated_at`, `warehouse`, `warehouse_id` |
| `saleReturnLineEntity` | `SaleReturnLineSerializer` | `pk`, `product_code`, `product_id`, `quantity`, `return_doc`, `return_doc_id`, `stock_move`, `stock_move_id`, `subtotal`, `total_cost`, `unit_cost`, `unit_price`, `unit_price_gross`, `uom`, `uom_id` |
| `payrollConceptEntity` | `PayrollConceptSerializer` | `is_active` |
| `taxPeriodEntity` | `TaxPeriodSerializer` | `closed_by`, `created_at`, `updated_at` |
| `creditCardStatementEntity` | `CreditCardStatementSerializer` | `amount_paid`, `charges_movement`, `charges_movement_id`, `outstanding_balance` |
| `creditLineEntity` | `CreditLineSerializer` | `is_active` |
| `paymentMethodEntity` | `PaymentMethodSerializer` | `created_at`, `effective_settlement_account`, `frozen_fields`, `is_integrated`, `linked_terminal_device_id`, `notes`, `pk`, `pos_session_locked`, `settlement_account_id`, `treasury_account_id`, `updated_at` |
| `terminalBatchEntity` | `TerminalBatchSerializer` | `bank_statement_line`, `bank_statement_line_data`, `commission_base`, `created_at`, `created_by`, `deposit_date`, `payment_count`, `settlement_date`, `settlement_journal_entry`, `settlement_journal_entry_data`, `status_display`, `supplier_invoice`, `supplier_invoice_data`, `terminal_reference` |
| `terminalDeviceEntity` | `PaymentTerminalDeviceSerializer` | `created_at`, `device_config`, `notes`, `pk`, `provider_id`, `status_display`, `updated_at` |
| `terminalProviderEntity` | `PaymentTerminalProviderSerializer` | `api_key`, `created_at`, `notes`, `provider_type_display`, `updated_at` |
| `terminalProviderApiKeyEntity` | `PaymentTerminalProviderSerializer` | `api_key`, `created_at`, `notes`, `provider_type_display`, `updated_at` |
| `treasuryAccountEntity` | `TreasuryAccountSerializer` | `default_bank_format`, `payment_methods`, `pos_session_locked`, `reconciliation_settings` |
| `treasuryMovementEntity` | `TreasuryMovementListSerializer` | `account`, `account_name`, `is_pending_registration`, `is_reconciled` |

## Propiedades del tipo que la entidad no usa en ninguna vista

| Entidad | Sin usar |
|---|---|
| `productVariantEntity` (45 de 51) | `allowed_sale_uoms`, `can_be_purchased`, `can_be_sold`, `category_id`, `category_name`, `cost_price`, `current_stock`, `effective_price_net`, `frozen_fields`, `has_bom`, `has_variants`, `id`, `image`, `image_catalog` … |
| `productEntity` (36 de 51) | `allowed_sale_uoms`, `allows_immediate_delivery`, `can_be_purchased`, `category_id`, `cost_price`, `effective_price_net`, `frozen_fields`, `has_bom`, `id`, `image_catalog`, `is_child_variant`, `list_price_net`, `manufacturable_quantity`, `mfg_enable_postpress` … |
| `workOrderEntity` (36 de 46) | `actual_quantity_produced`, `attachments`, `checkout_files`, `created_at`, `has_consumptions`, `id`, `is_cancellable`, `is_manual`, `main_product_id`, `materials`, `next_stage`, `outsourcing_status`, `prepress_archive`, `product` … |
| `deliveryCheckoutLineEntity` (36 de 41) | `allows_immediate_delivery`, `code`, `custom_specs`, `description`, `discount_amount`, `discount_percentage`, `fulfillment_mode`, `has_bom`, `id`, `internal_code`, `line_id`, `manufacturable_quantity`, `manufacturing_data`, `mfg_enable_postpress` … |
| `bankLoanEntity` (33 de 42) | `amortization_system`, `amortization_system_display`, `collateral_notes`, `created_at`, `created_by`, `created_by_name`, `credit_line`, `credit_line_display`, `credit_line_id`, `currency_display`, `disbursement_account`, `disbursement_account_name`, `first_due_date`, `id` … |
| `payrollEntity` (28 de 36) | `absent_days`, `advances_total`, `agreed_days`, `allocations`, `balance`, `base_salary`, `cap_warning`, `created_at`, `employee`, `employee_detail`, `employee_display_id`, `employee_name`, `employer_contribution`, `items` … |
| `treasuryMovementEntity` (26 de 37) | `billed_in_statement`, `card_purchase_group`, `card_purchase_group_detail`, `created_by`, `document_info`, `from_account`, `from_account_account_id`, `from_account_code`, `from_account_name`, `from_container_name`, `id`, `installment_number`, `involved_accounts`, `is_billed` … |
| `payrollEntity` (22 de 36) | `absent_days`, `agreed_days`, `allocations`, `balance`, `base_salary`, `cap_warning`, `created_at`, `employee`, `employee_detail`, `employee_display_id`, `id`, `items`, `journal_entry`, `notes` … |
| `checkEntity` (22 de 30) | `bank`, `bank_name`, `bounced_at`, `cleared_at`, `counterparty`, `counterparty_name`, `created_at`, `created_by`, `deposit_account`, `deposited_at`, `drawer_name`, `id`, `invoice`, `is_overdue` … |
| `salesInvoiceEntity` (21 de 31) | `adjustments`, `corrected_invoice`, `customer_name`, `due_date`, `id`, `is_sale_document`, `items`, `lines`, `order_delivery_status`, `partner_tax_id`, `payment_status`, `pending_amount`, `po_receiving_status`, `purchase_order` … |
| `purchaseNoteEntity` (21 de 31) | `adjustments`, `corrected_invoice`, `customer_name`, `due_date`, `id`, `is_sale_document`, `items`, `lines`, `order_delivery_status`, `partner_id`, `partner_tax_id`, `payment_status`, `pending_amount`, `po_receiving_status` … |
| `purchaseInvoiceEntity` (20 de 31) | `adjustments`, `corrected_invoice`, `customer_name`, `due_date`, `id`, `is_sale_document`, `items`, `lines`, `order_delivery_status`, `partner_tax_id`, `payment_status`, `pending_amount`, `po_receiving_status`, `purchase_order` … |
| `terminalProviderApiKeyEntity` (19 de 22) | `bank_treasury_account`, `bank_treasury_account_name`, `commission_expense_account`, `commission_expense_account_name`, `commission_iva_account`, `commission_iva_account_name`, `commission_product`, `commission_product_name`, `config`, `default_deposit_account`, `default_deposit_account_name`, `has_api_key`, `id`, `is_active` … |
| `employeeEntity` (18 de 30) | `asignacion_familiar`, `cargas_familiares`, `concept_amounts`, `contract_type`, `created_at`, `dias_pactados`, `end_date`, `gratificacion`, `id`, `isapre_amount_uf`, `jornada_hours`, `jornada_type`, `jornada_type_display`, `salud_type` … |
| `terminalProviderEntity` (18 de 22) | `bank_treasury_account`, `bank_treasury_account_name`, `commission_expense_account`, `commission_expense_account_name`, `commission_iva_account`, `commission_iva_account_name`, `commission_product`, `commission_product_name`, `config`, `default_deposit_account`, `default_deposit_account_name`, `has_api_key`, `id`, `masked_key` … |
| `treasuryAccountEntity` (18 de 26) | `account`, `account_number`, `allows_card`, `allows_cash`, `allows_check`, `allows_transfer`, `available_credit`, `available_liquidity`, `bank`, `bank_name`, `card_number`, `code`, `credit_limit`, `frozen_fields` … |
| `employeeMovementEntity` (16 de 26) | `allocations`, `created_at`, `employee_display_id`, `first_installment_month`, `first_installment_year`, `free_balance`, `id`, `installments`, `installments_count`, `is_editable`, `journal_entry`, `notes`, `payment_method_name`, `rate` … |
| `creditCardStatementEntity` (16 de 28) | `card_account`, `card_account_bank`, `created_at`, `created_by`, `created_by_name`, `credit_limit`, `fees_charged`, `id`, `interest_charged`, `is_overdue`, `minimum_payment`, `payment_account`, `payment_movement`, `payment_movement_id` … |
| `creditLineEntity` (16 de 24) | `auto_renewal`, `collateral_notes`, `commitment_fee`, `created_at`, `created_by`, `currency`, `id`, `interest_rate`, `notes`, `rate_basis`, `renewal_term_months`, `spread`, `treasury_account`, `updated_at` … |
| `inventoryDocumentEntity` (15 de 21) | `confirmed_by`, `confirmed_by_name`, `created_at`, `created_by`, `created_by_name`, `details`, `document_type_display`, `id`, `notes`, `partner`, `partner_name`, `source_document`, `source_document_id`, `source_document_type` … |
| `purchaseOrderEntity` (15 de 31) | `actual_receipt_date`, `invoice_details`, `is_invoiced`, `notes`, `payment_method`, `payment_method_ref_method_type`, `payment_method_ref_name`, `serialized_payments`, `supplier_reference`, `total_net`, `total_paid`, `total_tax`, `updated_at`, `work_order` … |
| `workOrderMaterialEntity` (14 de 23) | `actual_cost`, `component`, `component_code`, `document_type`, `is_available`, `is_outsourced`, `planned_cost`, `purchase_order_id`, `purchase_order_number`, `purchase_order_receiving_status`, `supplier`, `supplier_name`, `uom`, `uom_category` |
| `fiscalMatchEntity` (14 de 18) | `closed_period_alert`, `dte_type`, `erp_amount`, `erp_state`, `id`, `invoice`, `issue_error`, `notice`, `rcv_amount`, `rcv_documents`, `rcv_state`, `terminal_sales`, `tuu_amount`, `tuu_state` |
| `subscriptionEntity` (13 de 21) | `category_name`, `currency`, `end_date`, `id`, `notes`, `payment_day`, `payment_day_type`, `payment_interval_days`, `product`, `product_code`, `product_internal_code`, `recurrence_period`, `start_date` |
| `posSessionEntity` (13 de 22) | `current_cash`, `expected_cash`, `id_display`, `my_mode`, `opening_balance`, `total_check_sales`, `total_credit_sales`, `total_other_cash_inflow`, `total_other_cash_outflow`, `total_transfer_sales`, `treasury_account`, `treasury_account_name`, `user` |
| `saleOrderEntity` (13 de 25) | `deliveries`, `delivery_status`, `has_pending_work_orders`, `id`, `invoices`, `invoicing_status`, `notes`, `payment_method`, `payment_status`, `pos_session`, `pos_session_display`, `total_net`, `total_paid` |
| `terminalSaleEntity` (13 de 31) | `cashback_amount`, `currency`, `device`, `dte_type`, `id`, `installment_count`, `instance`, `location_id`, `raw_status`, `sale_amount`, `settlement_amount`, `settlement_id`, `tip_amount` |
| `rcvDocumentEntity` (12 de 27) | `acknowledged_at`, `company_rut`, `direction`, `exempt_amount`, `id`, `operation_type`, `other_taxes_total`, `period`, `reference_dte_type`, `reference_folio`, `service_indicator`, `vat_non_recoverable` |
| `contactEntity` (12 de 24) | `address`, `city`, `credit_available`, `credit_balance_used`, `credit_days`, `credit_enabled`, `credit_limit`, `id`, `is_default_customer`, `is_default_vendor`, `is_partner`, `payment_terms` |
| `bomEntity` (12 de 18) | `estimated_postpress_min`, `estimated_prepress_min`, `estimated_press_min`, `lines`, `notes`, `product_code`, `product_internal_code`, `product_name`, `updated_at`, `yield_quantity`, `yield_uom`, `yield_uom_name` |
| `accountEntity` (11 de 19) | `account_type_display`, `bs_category`, `bs_category_display`, `cf_category`, `frozen_fields`, `has_posted_items`, `id`, `is_category`, `is_reconcilable`, `is_selectable`, `parent` |
| `retainedEarningsEntity` (11 de 13) | `partner_account_id`, `partner_dividends_payable_balance`, `partner_earnings_balance`, `partner_equity_percentage`, `partner_excess_capital`, `partner_net_equity`, `partner_pending_capital`, `partner_provisional_withdrawals_balance`, `partner_total_contributions`, `partner_total_paid_in`, `tax_id` |
| `creditContactEntity` (10 de 18) | `code`, `credit_available`, `credit_days`, `credit_enabled`, `display_id`, `email`, `id`, `is_default_customer`, `phone`, `tax_id` |
| `noteLogisticsLineEntity` (10 de 18) | `allowsImmediateDelivery`, `manufacturingData`, `noteUnitPrice`, `originalQuantity`, `productCode`, `productId`, `reason`, `taxAmountPerUnit`, `trackInventory`, `uomName` |
| `receiptCheckoutLineEntity` (10 de 15) | `description`, `id`, `name`, `product_name`, `product_type`, `qty`, `receiving_warehouse`, `tax_rate`, `unit_cost`, `uom_name` |
| `paymentMethodEntity` (10 de 14) | `allow_for_purchases`, `allow_for_sales`, `id`, `is_terminal_integration`, `linked_terminal_device`, `method_type_display`, `requires_reference`, `settlement_account`, `settlement_account_name`, `treasury_account` |
| `terminalBatchEntity` (10 de 20) | `closed_at`, `commission_amount`, `commission_tax`, `display_id`, `gross_amount`, `id`, `notes`, `opened_at`, `payment_method`, `payment_method_name` |
| `statementEntity` (9 de 20) | `file_name`, `has_file`, `id`, `imported_at`, `imported_by_name`, `notes`, `reconciliation_progress`, `touched_lines`, `treasury_account` |
| `stockReportEntity` (9 de 16) | `category_id`, `category_name`, `code`, `id`, `internal_code`, `unit_cost`, `uom_display_available`, `uom_display_reserved`, `uom_display_stock` |
| `partnerMovementEntity` (9 de 16) | `created_by`, `created_by_name`, `distribution_resolution`, `journal_entry_display`, `journal_entry_id`, `partner`, `partner_name`, `stock_move`, `treasury_movement` |
| `loanInstallmentEntity` (9 de 21) | `clp_amount_paid`, `display_id`, `is_overdue`, `loan`, `loan_display_id`, `notes`, `paid_at`, `payment_movement`, `uf_value_used` |
| `creditHistoryEntryEntity` (8 de 14) | `created_at`, `credit_approval_task_details`, `customer`, `display_id`, `document`, `id`, `number`, `total` |
| `profitDistributionEntity` (8 de 16) | `fiscal_year_obj`, `is_loss`, `is_profit`, `lines`, `notes`, `result_snapshot_available`, `total_paid_dividend_amount`, `total_unpaid_dividend_amount` |
| `draftCartEntity` (8 de 10) | `created_at`, `customer_id`, `isCurrent`, `lock`, `name`, `session_local_id`, `updatedLabel`, `updated_at` |
| `payrollConceptEntity` (8 de 13) | `account`, `account_name`, `category_display`, `default_amount`, `formula`, `formula_type`, `frozen_fields`, `is_system` |
| `orderLineEntity` (7 de 29) | `available_stock`, `is_production_finished`, `manufacturable_quantity`, `quantity_pending`, `track_inventory`, `unit_name`, `uom_name` |
| `rcvImportEntity` (7 de 22) | `api_key`, `error_code`, `error_message`, `id`, `triggered_by`, `triggered_by_name`, `warnings` |
| `workbenchItemEntity` (7 de 18) | `from_account`, `identifier`, `is_batch`, `is_pending_registration`, `movement_type`, `name`, `to_account` |
| `accountMappingEntity` (7 de 11) | `account_type`, `balance`, `frozen_fields`, `is_reconcilable`, `is_selectable`, `level`, `parent` |
| `stockMoveEntity` (7 de 14) | `description`, `destination_location`, `display_id`, `id`, `product_code`, `product_internal_code`, `source_location` |
| `rcvImportSummaryEntity` (6 de 14) | `detail_count`, `detail_total`, `has_detail`, `id`, `vat_common_use`, `vat_non_recoverable` |
| `workbenchLineEntity` (6 de 15) | `balance`, `matched_payment_info`, `reconciliation_group_data`, `reconciliation_state`, `reconciliation_state_display`, `transaction_id` |
| `loanInstallmentEntity` (6 de 7) | `due_date`, `insurance_amount`, `interest_amount`, `outstanding_balance`, `principal_amount`, `total_amount` |
| `inventoryCountEntity` (6 de 14) | `applied_at`, `created_by`, `document_id`, `lines`, `notes`, `status_display` |
| `inventoryCountLineEntity` (6 de 12) | `_diff`, `difference`, `has_difference`, `product`, `product_internal_code`, `unit_cost` |
| `inputUsedInEntity` (6 de 11) | `bom_cost`, `component_cost`, `delta_cost`, `delta_pct`, `price_net`, `product_id` |
| `posTerminalEntity` (6 de 12) | `allowed_payment_methods`, `default_treasury_account_name`, `id`, `ip_address`, `pos_session_locked`, `serial_number` |
| `terminalDeviceEntity` (6 de 10) | `id`, `is_active`, `model`, `provider`, `status`, `supported_payment_methods` |
| `unbilledChargeEntity` (6 de 17) | `id`, `isInstallmentInterest`, `originalPendingCharge`, `partnerName`, `purchaseGroupDetail`, `purchaseOrderDisplayId` |
| `journalEntryEntity` (5 de 12) | `id`, `number`, `source_content_type_id`, `source_document`, `source_object_id` |
| `rcvApiKeyEntity` (5 de 8) | `exhausted_until`, `id`, `is_active`, `last_error`, `last_used_at` |
| `absenceEntity` (5 de 11) | `created_at`, `employee`, `id`, `notes`, `updated_at` |
| `categoryEntity` (5 de 11) | `asset_account`, `expense_account`, `id`, `income_account`, `parent` |
| `terminalSyncRunEntity` (5 de 17) | `error_message`, `id`, `triggered_by`, `triggered_by_name`, `warnings` |
| `creditLedgerEntryEntity` (4 de 14) | `credit_approval_task_details`, `due_date`, `id`, `number` |
| `statementLineEntity` (4 de 14) | `id`, `reconciliation_group_data`, `reconciliation_status`, `transaction_id` |
| `budgetVarianceEntity` (4 de 14) | `id`, `month_variance`, `type`, `ytd_variance` |
| `costsWorkOrdersEntity` (4 de 7) | `deviation_pct`, `id`, `unit_bom_cost`, `units` |
| `inventoryDocumentDetailEntity` (4 de 12) | `id`, `product_code`, `product_internal_code`, `source_warehouse` |
| `uomEntity` (4 de 11) | `id`, `name_plural`, `name_singular`, `rounding` |
| `partnerEntity` (4 de 13) | `id`, `partner_account_id`, `partner_excess_capital`, `tax_id` |
| `taxPeriodEntity` (4 de 9) | `closed_at`, `closed_by_name`, `id`, `month` |
| `bankLoanOverviewEntity` (4 de 9) | `id`, `loan_number`, `next_due_date`, `next_installment_amount` |
| `posSessionSaleRowEntity` (4 de 16) | `counts`, `customer_id`, `id`, `label` |
| `rcvImportAttemptEntity` (3 de 9) | `api_key`, `id`, `rate_limit_remaining` |
| `noteLogisticsLineEntity` (3 de 11) | `quantity_delivered`, `quantity_received`, `uom_id` |
| `partnerEntryEntity` (3 de 6) | `_index`, `_onAmountChange`, `_totalCapital` |
| `groupEntity` (3 de 5) | `id`, `is_system`, `kind` |
| `userEntity` (3 de 9) | `first_name`, `id`, `last_name` |
| `journalEntryLineEntity` (2 de 8) | `id`, `partner` |
| `ledgerMovementEntity` (2 de 11) | `entry_id`, `id` |
| `payrollAdvanceEntity` (2 de 11) | `allocationId`, `assigned` |
| `attributeEntity` (2 de 7) | `id`, `is_required` |
| `distributionPartnerEntity` (2 de 15) | `partnerId`, `percentageAfter` |
| `unifiedPaymentEntity` (2 de 7) | `payroll_display_id`, `type` |
| `subscriptionNoteEntity` (2 de 8) | `id`, `number` |
| `subscriptionOrderEntity` (2 de 8) | `id`, `number` |
| `statementChargeEntity` (2 de 15) | `originalPendingCharge`, `partnerName` |
| `budgetEntity` (1 de 5) | `id` |
| `cashFlowCulpritEntity` (1 de 4) | `type` |
| `payrollLineEntity` (1 de 8) | `description` |
| `procurementPendingEntity` (1 de 7) | `order_id` |
| `madeMaterialsEntity` (1 de 6) | `component_id` |
| `inputByProductEntity` (1 de 4) | `product_id` |
| `salesImpactEntity` (1 de 9) | `key` |
| `salesCustomersEntity` (1 de 5) | `id` |
| `salesSharesEntity` (1 de 5) | `key` |
| `stockVariantsEntity` (1 de 5) | `id` |
| `stockFlowsEntity` (1 de 3) | `key` |
| `stockAdjustmentsEntity` (1 de 4) | `key` |
| `warehouseEntity` (1 de 7) | `id` |
| `projectionRowEntity` (1 de 6) | `type` |
| `purchaseFulfillmentEntity` (1 de 15) | `lines` |
| `purchaseReceiptEntity` (1 de 13) | `lines` |
| `purchaseReceiptLineEntity` (1 de 7) | `stock_move` |
| `purchaseReturnEntity` (1 de 13) | `lines` |
| `purchaseReturnLineEntity` (1 de 7) | `stock_move` |
| `saleDeliveryEntity` (1 de 13) | `lines` |
| `saleDeliveryLineEntity` (1 de 7) | `stock_move` |
| `saleFulfillmentEntity` (1 de 15) | `lines` |
| `saleReturnEntity` (1 de 13) | `lines` |
| `saleReturnLineEntity` (1 de 5) | `id` |
| `terminalSaleItemEntity` (1 de 5) | `id` |
| `terminalSaleReconciliationEntity` (1 de 5) | `id` |

## Campos declarados que no entran en la tabla

| Entidad | Ocultos |
|---|---|
| `orderLineEntity` | `description`, `unitCost`, `received`, `receivedQty`, `pending`, `availability`, `ov`, `ocs`, `order` |
| `ledgerMovementEntity` | `reference`, `partner` |
| `rcvDocumentEntity` | `customerName`, `vatAmount` |
| `rcvImportEntity` | `contactsCreated` |
| `contactEntity` | `contactType`, `riskLevel`, `creditAlert` |
| `creditContactEntity` | `balanceFlow`, `lastEvaluated` |
| `budgetEntity` | `startDate`, `endDate` |
| `absenceEntity` | `absenceTypeLabel` |
| `employeeEntity` | `name`, `contractType` |
| `attributeEntity` | `code`, `valueType` |
| `categoryEntity` | `productCount` |
| `productEntity` | `availabilityLine` |
| `warehouseEntity` | `stockedProductCount`, `stockUnits` |
| `workOrderEntity` | `customer`, `quantityLabel` |
| `workOrderMaterialEntity` | `consumedQty` |
| `purchaseOrderEntity` | `receiving`, `lines`, `pending` |
| `subscriptionEntity` | `period` |
| `saleOrderEntity` | `lines`, `pending` |
| `bankEntity` | `accounts` |
| `checkEntity` | `direction` |
| `creditCardStatementEntity` | `paidAt`, `paymentAccountName`, `notes` |
| `terminalSaleEntity` | `sequenceNumber`, `provider`, `device`, `cardBrand` |
| `terminalSyncRunEntity` | `attempts` |
| `treasuryAccountEntity` | `ledgerAccount` |
| `treasuryMovementEntity` | `createdAt`, `createdBy`, `reason` |
| `unbilledChargeEntity` | `description`, `reference` |

## Vistas derivadas sin serializer de modelo (60)

Filas de analítica, reportes o tipos locales: vienen de endpoints que arman diccionarios, así que no se pueden auditar contra un serializer. Se revisan contra su vista o función de servicio.

`orderLineEntity`, `closureEntity`, `journalEntryLineEntity`, `rcvImportSummaryEntity`, `rcvImportAttemptEntity`, `creditHistoryEntryEntity`, `creditLedgerEntryEntity`, `workbenchLineEntity`, `workbenchItemEntity`, `simulationMatchEntity`, `accountMappingEntity`, `budgetExecutionEntity`, `budgetVarianceEntity`, `cashFlowMaturityEntity`, `loanInstallmentEntity`, `payrollLineEntity`, `payrollAdvanceEntity`, `costsPurchasesEntity`, `inventoryCountLineEntity`, `procurementSuppliersEntity`, `procurementPendingEntity`, `madeOrdersEntity`, `salesImpactEntity`, `salesCustomersEntity`, `salesSharesEntity`, `stockWarehousesEntity`, `stockVariantsEntity`, `stockFlowsEntity`, `stockAdjustmentsEntity`, `stockReportEntity`, `subscriptionRowsEntity`, `noteLogisticsLineEntity`, `noteLogisticsLineEntity`, `paymentHistoryEntity`, `distributionPartnerEntity`, `partnerEntryEntity`, `partnerLedgerEntity`, `pendingDividendEntity`, `projectionRowEntity`, `draftCartEntity`, `outsourcedPurchaseEntity`, `partnerTransactionEntity`, `receiptCheckoutLineEntity`, `subscriptionNoteEntity`, `subscriptionOrderEntity`, `deliveryCheckoutLineEntity`, `saleNoteEntity`, `fiscalMatchEntity`, `bankEntity`, `bankCheckingAccountEntity`, `bankCreditCardEntity`, `bankLoanOverviewEntity`, `loanInstallmentEntity`, `loanScheduleRowEntity`, `posSessionSaleRowEntity`, `posSessionActivityEntity`, `statementChargeEntity`, `terminalSaleItemEntity`, `terminalSaleReconciliationEntity`, `unbilledChargeEntity`

## A revisar a mano (21)

Tipos de modelo sin serializer emparejado por nombre.

| Entidad | Tipo | Motivo |
|---|---|---|
| `accountEntity` | `AccountWithChildren` | sin serializer con ese nombre |
| `ledgerMovementEntity` | `LedgerMovement` | sin serializer con ese nombre |
| `rcvApiKeyEntity` | `RcvApiKey` | sin serializer con ese nombre |
| `rcvDocumentEntity` | `RcvDocument` | sin serializer con ese nombre |
| `rcvImportEntity` | `RcvImport` | sin serializer con ese nombre |
| `contactCreditDocumentEntity` | `ContactCreditDocument` | sin serializer con ese nombre |
| `creditContactEntity` | `CreditContact` | sin serializer con ese nombre |
| `importWarningEntity` | `ImportWarning` | sin serializer con ese nombre |
| `cashFlowCulpritEntity` | `CulpritAccount` | sin serializer con ese nombre |
| `costsWorkOrdersEntity` | `CostsWorkOrder` | sin serializer con ese nombre |
| `madeMaterialsEntity` | `MadeMaterial` | sin serializer con ese nombre |
| `inputByProductEntity` | `InputByProduct` | sin serializer con ese nombre |
| `inputUsedInEntity` | `SourcingParent` | sin serializer con ese nombre |
| `subscriptionPaymentsEntity` | `SubscriptionPayment` | sin serializer con ese nombre |
| `profitDistributionEntity` | `ProfitDistribution` | sin serializer con ese nombre |
| `unifiedPaymentEntity` | `UnifiedPayment` | sin serializer con ese nombre |
| `purchaseFulfillmentEntity` | `PurchaseFulfillment` | sin serializer con ese nombre |
| `saleFulfillmentEntity` | `SaleFulfillment` | sin serializer con ese nombre |
| `auditLogEntity` | `AuditLog` | sin serializer con ese nombre |
| `groupEntity` | `Group` | sin serializer con ese nombre |
| `userEntity` | `AppUser` | sin serializer con ese nombre |
