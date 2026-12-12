-- Name the selling app on store orders bought in JoyoFit or JoyoArto before the billing code recorded it
-- (payment.source; RevKlik forwards it as the event's product). Play: the order belongs to a token verified under
-- that app's package (renewal ids are the first order id plus "..N"). App Store: only accounts whose every App Store
-- subscription is that app's, since the ledger row does not keep its original transaction.
UPDATE `payment` SET `source` = 'joyofit'
WHERE `source` IS NULL AND `order_id` LIKE 'google:%' AND EXISTS (
  SELECT 1 FROM `google_purchase` gp
  WHERE gp.`package_name` = 'com.joyodigitama.joyofit' AND gp.`user_id` = `payment`.`user_id`
    AND substr(gp.`latest_order_id`, 1, instr(gp.`latest_order_id` || '..', '..') - 1)
      = substr(substr(`payment`.`order_id`, 8), 1, instr(substr(`payment`.`order_id`, 8) || '..', '..') - 1)
);
--> statement-breakpoint
UPDATE `payment` SET `source` = 'joyofit'
WHERE `source` IS NULL AND `order_id` LIKE 'apple:%'
  AND EXISTS (SELECT 1 FROM `apple_subscription` a WHERE a.`user_id` = `payment`.`user_id` AND a.`product_id` LIKE 'com.joyodigitama.joyofit.%')
  AND NOT EXISTS (SELECT 1 FROM `apple_subscription` a WHERE a.`user_id` = `payment`.`user_id` AND a.`product_id` NOT LIKE 'com.joyodigitama.joyofit.%');
--> statement-breakpoint
UPDATE `payment` SET `source` = 'joyoarto'
WHERE `source` IS NULL AND `order_id` LIKE 'apple:%'
  AND EXISTS (SELECT 1 FROM `apple_subscription` a WHERE a.`user_id` = `payment`.`user_id` AND a.`product_id` LIKE 'com.joyodigitama.joyoarto.%')
  AND NOT EXISTS (SELECT 1 FROM `apple_subscription` a WHERE a.`user_id` = `payment`.`user_id` AND a.`product_id` NOT LIKE 'com.joyodigitama.joyoarto.%');
