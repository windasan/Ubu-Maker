UPDATE hr_roster SET category='Arsip duplikat', active=0
WHERE employee='U04009' AND lower(trim(name))='vestika riyanjani'
AND category='Villa full-operate' AND EXISTS (
 SELECT 1 FROM members WHERE employee='U01009' AND lower(nickname)='vestika'
);
