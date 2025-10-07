# PW1

## PW1-A

    Moodle Task - PW1-A

    On Moodle, discuss the following question and submit this section’s screenshot (2.1):

    Did you observe any differences when changing the order of the lines manipulating the transformations?

-------------

    We got the same results when changing the order of the lines because these functions are applied one by one and not all at the same time, making the order irrelevant.


![Screenshot 1](2.1.png) 

## PW1-B

    Moodle Task - PW1-B

    On Moodle, discuss the following question and submit this section’s screenshots (2.2):

    What were the differences between setting the rotation property and calling the rotateX() function? Did it behave as it would in WebGL/WebCGF?

---------

    When setting the rotation property we are changing the rotation to the specified value, so changing it multiple times behaves the same as doing it just once. However, when calling rotateX() we are adding a value to the pre-existing rotation.x value, making multiple calls behave differently from just one. This is how it would behave in WebGL/WebCGF.

![Screenshot 2](2.2.png) 

## PW1-C

    On Moodle, discuss the following questions and submit this section’s screenshots (4.1 - 4.4). Consider Phong's local illumination model as a reference, characterized by the three components: ambient, diffuse and specular.

    How does the shininess affect the material components (ambient, diffuse, specular)?

    What were the visual differences between changing the point or the ambient light to red?

    What changed visually in the scene when the light source was moved? How is that change connected to the local illumination model?

----

    The shininess seems to only affect the specular component of the material, as the other components stayed unchanged when we increased the shininess to 100.

    When changing the point light, the floor was colored red, due to it's high shininess value. All the other objects were also changed into a strong red color. However, when changing the ambient light to red with a white point light all objects retained their original colors, with only a very subtle touch of red. The outside walls were fully red, as the white light couldn't reach them from it's source position.

    With the light position moved to below the floor, every object's specular and diffuse components was changed to 0, which results in every one of them in appearing very red again. 


![Screenshot 3](4.1.png) 

![Screenshot 4](4.2.png) 

![Screenshot 4](4.3.png) 

![Screenshot 4](4.4.png) 

## PW1-D

    On Moodle, discuss the following questions and submit this section’s screenshots (4.5, 4.6):
    
    Were there any unexpected behaviors with any of the requested changes?
    
    Did the light helper behave as expected?

----


    Since a directional light with the same intensity is pointing in the same direction as the spotlight, increasing the penumbra makes it harder to notice the spotlight’s effect—some areas look the same whether the spotlight is enabled or not. This effect disappears when the directional light is turned off, as the spotlight’s contribution becomes clearly visible.

    The helper behaved as expected.

![Screenshot 4](4.5.png) 

![Screenshot 4](4.6.png) 


## PW1-E

    Moodle Task - PW1-E

    On Moodle, discuss the following questions and submit this section’s screenshots (5.1, 5.2):

    Were you able to see changes in real time of the wrap mode? What was necessary for those changes to happen?

----
    We were able to see changes in real time and we used a if else statement in the MyGuiInterface.js file to achieve these results.


![Screenshot 4](5.1.png) 

![Screenshot 4](5.2.png) 