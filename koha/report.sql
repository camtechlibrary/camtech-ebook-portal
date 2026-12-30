SELECT o.issue_id,
       b.borrowernumber,
       LOWER(TRIM(IF(b.emailpro LIKE '%@camtech.edu.kh%', b.emailpro, COALESCE(NULLIF(b.email, ''), b.emailpro, '')))) AS email,
       TRIM(CONCAT_WS(' ', b.firstname, b.surname)) AS name,
       bib.title,
       DATE(o.issuedate) AS issuedate,
       DATE(o.date_due) AS date_due,
       DATE(o.returndate) AS returndate
FROM old_issues o
JOIN borrowers b ON b.borrowernumber = o.borrowernumber
LEFT JOIN items it ON it.itemnumber = o.itemnumber
LEFT JOIN biblio bib ON bib.biblionumber = it.biblionumber
WHERE o.issue_id > <<After>>
  AND o.returndate >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
ORDER BY o.issue_id
