(setq grand 9223372036854775807)
(println "Un entier ordinaire :" (_texte grand) "+ 1 =" (_texte (+ grand 1)))
(println
   "Un entier long :"
   (_texte (longinteger grand))
   "+ 1 ="
   (_texte (+ (longinteger grand) 1))
)
(setq f (longinteger 1))
(loop i 
   (irange 1 101 1)
   (setq f (* f i))
)
(println "100! a" (_texte (longueur (chaîne f))) "chiffres :" (_texte f))
(setq p (^^ (longinteger 2) 1000))
(setq somme_chiffres 0)
(loop c 
   (chaîne p)
   (setq somme_chiffres (p+ somme_chiffres (entier c)))
)
(println
   "2 ** 1000 a"
   (_texte (longueur (chaîne p)))
   "chiffres, dont la somme vaut"
   (_texte somme_chiffres)
)
(setq a (longinteger 0))
(setq b (longinteger 1))
(loop i 
   (irange 0 300 1)
   (setq suivant (p+ a b))
   (setq a b)
   (setq b suivant)
)
(println "Le 300e nombre de Fibonacci :" (_texte a))
(println "Est-il divisible par 7 ?" (_texte (= (_% a 7) 0)))
